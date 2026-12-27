#include <event2/event.h>
#include <event2/http.h>
#include <event2/buffer.h>
#include <event2/bufferevent_ssl.h>
#include <openssl/ssl.h>
#include <openssl/sha.h>
#include <sqlite3.h>
#include <stdio.h>
#include <stdlib.h>
#include <signal.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <string.h>
#include <time.h>
#include <arpa/inet.h>
static char authority[272],origin_url[288],redirect_url[290];
#define MB (1024*1024)
static sqlite3 *db;
static char generation[33];
typedef struct evhttp_request Req;
static void sql(const char *q){
 if(sqlite3_exec(db,q,NULL,NULL,NULL)!=SQLITE_OK){fprintf(stderr,"%s\n",sqlite3_errmsg(db));exit(1);}
}
static sqlite3_stmt *stmt(const char *q){
 sqlite3_stmt *s;
 if(sqlite3_prepare_v2(db,q,-1,&s,NULL)!=SQLITE_OK)exit(1);
 return s;
}
static void header(Req *r,const char *n,const char *v){
 evhttp_add_header(evhttp_request_get_output_headers(r),n,v);
}
static void sendbuf(Req *r,int status,const char *type,struct evbuffer *b){
 header(r,"Content-Type",type);
 evhttp_send_reply(r,status,NULL,b);
 if(b)evbuffer_free(b);
}
static void reply(Req *r,int status,const char *data){
 struct evbuffer *b=evbuffer_new();
 evbuffer_add(b,data,strlen(data));
 sendbuf(r,status,"application/json",b);
}
static void file(Req *r,const char *path,const char *mime){
 struct stat st;
 int fd=open(path,O_RDONLY|O_NOFOLLOW);
 if(fd<0||fstat(fd,&st)||!S_ISREG(st.st_mode)){
  if(fd>=0)close(fd);
  return reply(r,404,"{}");
 }
 struct evbuffer *b=evbuffer_new();
 if(evbuffer_add_file(b,fd,0,st.st_size)<0){close(fd);evbuffer_free(b);return reply(r,500,"{}");}
 sendbuf(r,200,mime,b);
}
static void version(Req *r,sqlite3_int64 rev){
 char id[40];snprintf(id,sizeof id,"%lld",(long long)rev);header(r,"X-Revision",id);
}
#include "credentials.h"
#include "books.h"
#include "git.h"
// Connection-local leases: the HTTP event loop serializes claims and writes.
static const char *editor(Req *r){
 const char *v=evhttp_find_header(evhttp_request_get_input_headers(r),"X-Editor");
 return v&&strlen(v)==32&&strspn(v,"0123456789abcdef")==32?v:"";
}
static void expire(void){
 sql("CREATE TEMP TABLE IF NOT EXISTS leases(book INTEGER,k TEXT,owner TEXT,until INTEGER,PRIMARY KEY(book,k));DELETE FROM leases WHERE until<=unixepoch()");
}
static int apply_leases(const char *who,int book,const char *body,int len){
 if(!*who||len>65536||!body)return 0;
 expire();
 sqlite3_stmt *s=stmt("DELETE FROM leases WHERE book=?1 AND owner=?2 AND k IN (SELECT value FROM json_each(?3,'$.release'))");
 sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,who,-1,SQLITE_STATIC);sqlite3_bind_text(s,3,body,len,SQLITE_STATIC);
 if(!finish(s))return 0;
 s=stmt("INSERT INTO leases SELECT ?1,value,?2,unixepoch()+30 FROM json_each(?3,'$.take') WHERE type='text' AND length(value)<=512 AND json_valid(value) LIMIT 512 ON CONFLICT(book,k) DO UPDATE SET until=excluded.until WHERE owner=excluded.owner");
 sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,who,-1,SQLITE_STATIC);sqlite3_bind_text(s,3,body,len,SQLITE_STATIC);
 if(!finish(s))return 0;
 return 1;
}
#include <wslay/wslay.h>
#include <event2/bufferevent.h>
#include <strings.h>
typedef struct Peer {
 struct Peer *next;
 struct evhttp_connection *conn;
 struct bufferevent *bev;
 wslay_event_context_ptr ws;
 char owner[33],*last;
 int book,dead;
} Peer;
static Peer *peers;
static ssize_t ws_in(wslay_event_context_ptr ctx,uint8_t *buf,size_t n,int flags,void *arg){
 (void)flags;
 size_t got=bufferevent_read(((Peer*)arg)->bev,buf,n);
 if(got)return got;
 wslay_event_set_error(ctx,WSLAY_ERR_WOULDBLOCK);return -1;
}
static ssize_t ws_out(wslay_event_context_ptr ctx,const uint8_t *buf,size_t n,int flags,void *arg){
 (void)ctx;(void)flags;
 struct bufferevent *bev=((Peer*)arg)->bev;
 if(evbuffer_get_length(bufferevent_get_output(bev))>1024*1024||bufferevent_write(bev,buf,n))return -1;
 return n;
}
static void snapshot(Peer *p,int ack){
 if(p->dead||!*p->owner)return;
 sqlite3_stmt *s=stmt("SELECT json_object('rev',coalesce((SELECT rev FROM books WHERE id=?1),0),"
 "'locks',json((SELECT json_group_object(k,owner=?2) FROM leases WHERE book=?1)),"
 "'online',(SELECT count(*) FROM books),'git',(SELECT json_object('err',err,'rev',rev,'pushed',pushed,'queued',EXISTS(SELECT 1 FROM pending WHERE book=?1)) FROM books WHERE id=?1))");
 sqlite3_bind_int(s,1,p->book);sqlite3_bind_text(s,2,p->owner,-1,SQLITE_STATIC);
 if(sqlite3_step(s)==SQLITE_ROW){
 const char *v=(const char*)sqlite3_column_text(s,0);
 if(ack||!p->last||strcmp(p->last,v)){
 free(p->last);p->last=strdup(v);
 char *msg=sqlite3_mprintf("[%d,%s]",ack,v);
 if(!msg)p->dead=1;
 else{
 struct wslay_event_msg frame={WSLAY_TEXT_FRAME,(const uint8_t*)msg,strlen(msg)};
 if(wslay_event_queue_msg(p->ws,&frame))p->dead=1;
 sqlite3_free(msg);
 }
 }
 }else p->dead=1;
 sqlite3_finalize(s);
}
static void broadcast(void){
 if(!peers)return;
 expire();
 for(Peer *p=peers;p;p=p->next){
 snapshot(p,0);
 if(!p->dead&&wslay_event_send(p->ws))p->dead=1;
 }
}
static void ws_message(wslay_event_context_ptr ctx,const struct wslay_event_on_msg_recv_arg *m,void *arg){
 (void)ctx;Peer *p=arg;
 if(m->opcode!=WSLAY_TEXT_FRAME||p->dead)return;
 if(wslay_event_get_queued_msg_count(ctx)>16){p->dead=1;return;}
 sqlite3_stmt *s=stmt("SELECT json_extract(?1,'$.owner'),json_extract(?1,'$.book'),json_extract(?1,'$.id'),json_extract(?1,'$.generation')");
 sqlite3_bind_text(s,1,(const char*)m->msg,m->msg_length,SQLITE_STATIC);
 int ack=0;
 if(sqlite3_step(s)==SQLITE_ROW){
 const char *owner=(const char*)sqlite3_column_text(s,0),*epoch=(const char*)sqlite3_column_text(s,3);
 int book=sqlite3_column_int(s,1);
 if(owner&&strlen(owner)==32&&strspn(owner,"0123456789abcdef")==32&&epoch&&!strcmp(epoch,generation)&&
 (!*p->owner||(!strcmp(p->owner,owner)&&p->book==book))){
 strcpy(p->owner,owner);p->book=book;ack=sqlite3_column_int(s,2);
 }
 }
 sqlite3_finalize(s);
 if(ack<=0||!apply_leases(p->owner,p->book,(const char*)m->msg,m->msg_length)){p->dead=1;return;}
 snapshot(p,ack);
}
static void ws_drop(Peer *p){
 Peer **slot=&peers;
 while(*slot&&*slot!=p)slot=&(*slot)->next;
 if(!*slot)return;
 *slot=p->next;
 int shared=0;
 for(Peer *q=peers;q;q=q->next)if(!strcmp(q->owner,p->owner))shared=1;
 if(!shared&&*p->owner){
 sqlite3_stmt *s=stmt("DELETE FROM leases WHERE owner=?");
 sqlite3_bind_text(s,1,p->owner,-1,SQLITE_STATIC);finish(s);
 }
 bufferevent_setcb(p->bev,NULL,NULL,NULL,NULL);
 evhttp_connection_free(p->conn);
 wslay_event_context_free(p->ws);free(p->last);free(p);
 broadcast();
}
static void ws_read(struct bufferevent *bev,void *arg){
 (void)bev;Peer *p=arg;
 if(wslay_event_recv(p->ws)||p->dead){ws_drop(p);return;}
 broadcast();
 if(!wslay_event_want_read(p->ws)){
 p->dead=1;bufferevent_disable(p->bev,EV_READ);
 }
}
static void ws_error(struct bufferevent *bev,short events,void *arg){
 (void)bev;(void)events;ws_drop(arg);
}
static void ws_tick(evutil_socket_t fd,short what,void *arg){
 (void)fd;(void)what;(void)arg;
 sweep_logins();
 for(Peer *p=peers,*next;p;p=next){next=p->next;if(p->dead)ws_drop(p);}
 broadcast();
}
static void upgrade(Req *r){
 struct evkeyvalq *h=evhttp_request_get_input_headers(r);
 const char *key=evhttp_find_header(h,"Sec-WebSocket-Key"),*origin=evhttp_find_header(h,"Origin"),
 *v=evhttp_find_header(h,"Sec-WebSocket-Version"),*u=evhttp_find_header(h,"Upgrade"),*c=evhttp_find_header(h,"Connection");
 if(evhttp_request_get_command(r)!=EVHTTP_REQ_GET||!origin||strcmp(origin,origin_url)||!key||strlen(key)!=24||
 !v||strcmp(v,"13")||!u||strcasecmp(u,"websocket")||!c||!strcasestr(c,"upgrade"))return reply(r,403,"{}");
 unsigned char hash[20],accept[32],decoded[24];char input[64],response[256];
 if(strcmp(key+22,"==")||EVP_DecodeBlock(decoded,(const unsigned char*)key,24)!=18)return reply(r,400,"{}");
 snprintf(input,sizeof input,"%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11",key);
 SHA1((unsigned char*)input,strlen(input),hash);EVP_EncodeBlock(accept,hash,20);
 struct wslay_event_callbacks callbacks={.recv_callback=ws_in,.send_callback=ws_out,.on_msg_recv_callback=ws_message};
 Peer *p=calloc(1,sizeof *p);
 if(!p||wslay_event_context_server_init(&p->ws,&callbacks,p)){free(p);return reply(r,500,"{}");}
 wslay_event_config_set_max_recv_msg_length(p->ws,65536);
 p->next=peers;peers=p;
 p->conn=evhttp_request_get_connection(r);p->bev=evhttp_connection_get_bufferevent(p->conn);
 bufferevent_setcb(p->bev,ws_read,NULL,ws_error,p);
 struct timeval timeout={45,0};
 bufferevent_set_timeouts(p->bev,&timeout,&timeout);
 snprintf(response,sizeof response,"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n",accept);
 bufferevent_write(p->bev,response,strlen(response));bufferevent_enable(p->bev,EV_READ|EV_WRITE);
}
static void leases(Req *r,int book,sqlite3_int64 rev,const char *body,int len){
 const char *who=editor(r);
 if(!apply_leases(who,book,body,len))return reply(r,400,"{}");
 broadcast();sqlite3_stmt *s;
 version(r,rev);
 s=stmt("SELECT json_group_object(k,owner=?2) FROM leases WHERE book=?1");
 sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,who,-1,SQLITE_STATIC);jsonrow(r,s);
}
static int writable(Req *r,int book,const char *body,int len){
 expire();
 // Compare existing components by ID, independent of their order. Legacy IDs
 // are derived from the original position until the first successful save.
 sqlite3_stmt *s=stmt(
 "WITH old AS (SELECT json_extract(n.value,'$.id') nid,coalesce(json_extract(b.value,'$.cid'),'old'||b.key) cid,json_remove(b.value,'$.cid') data FROM books t,json_each(t.doc) n,json_each(n.value,'$.blocks') b WHERE t.id=?1),"
 " fresh AS MATERIALIZED (SELECT json_extract(n.value,'$.id') nid,json_extract(b.value,'$.cid') cid,json_remove(b.value,'$.cid') data FROM json_each(?2) n,json_each(n.value,'$.blocks') b)"
 " SELECT 1 FROM old o LEFT JOIN fresh f USING(nid,cid) WHERE o.data IS NOT f.data AND NOT EXISTS(SELECT 1 FROM leases WHERE book=?1 AND k=json_array(o.nid,o.cid) AND owner=?3)"
 " UNION ALL SELECT 1 FROM fresh GROUP BY nid,cid HAVING count(*)>1 OR cid IS NULL"
 " UNION ALL SELECT 1 FROM json_each(?2) GROUP BY json_extract(value,'$.id') HAVING count(*)>1 OR json_type(value,'$.id') IS NOT 'text'"
 " UNION ALL SELECT 1 FROM json_each(?2) n JOIN leases l ON l.book=?1 AND l.owner!=?3 AND json_extract(l.k,'$[0]')=json_extract(n.value,'$.id') WHERE json_extract(n.value,'$.deleted')=1 LIMIT 1");
 sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,body,len,SQLITE_STATIC);sqlite3_bind_text(s,3,editor(r),-1,SQLITE_STATIC);
 int ok=sqlite3_step(s)==SQLITE_DONE;sqlite3_finalize(s);return ok;
}
static void store(Req *r,const char *body,int len,sqlite3_int64 rev,int book){
 const char *match=evhttp_find_header(evhttp_request_get_input_headers(r),"If-Match");
 char id[40];snprintf(id,sizeof id,"\"%lld\"",(long long)rev);
 if(!match||strcmp(id,match))return reply(r,409,"{}");
 if(len>12*MB)return reply(r,413,"{}");
 if(!len||memchr(body,0,len))return reply(r,400,"{}");
 if(!compatible_blocks(body,len,0)||!valid_ids(body,len)||!unique_keys(body,len))return reply(r,422,"\"组件或格式版本不兼容，请刷新或升级云笺\"");
 if(!writable(r,book,body,len))return reply(r,423,"{}");
 sqlite3_stmt *s=stmt("UPDATE books SET doc=?1,rev=rev+1 WHERE id=?2 AND json_valid(?1) AND json_type(?1)='array' AND NOT EXISTS(SELECT 1 FROM json_each(?1) WHERE json_type(value,'$.title') IS NOT 'text' OR json_type(value,'$.blocks') IS NOT 'array')");
 sqlite3_bind_int(s,2,book);
 sqlite3_bind_text(s,1,body,len,SQLITE_STATIC);
 int ok=sqlite3_step(s)==SQLITE_DONE&&sqlite3_changes(db)==1;
 sqlite3_finalize(s);
 if(!ok)return reply(r,400,"{}");
 broadcast();version(r,rev+1);
 reply(r,200,"{}");
}
static void asset(Req *r,const char *body,int len){
 if(!len)return reply(r,400,"{}");
 unsigned char digest[32];char name[65];
 SHA256((const unsigned char*)body,len,digest);
 for(int i=0;i<32;i++)sprintf(name+2*i,"%02x",digest[i]);
 sqlite3_stmt *s=stmt("INSERT OR IGNORE INTO files VALUES(?,?)");
 sqlite3_bind_text(s,1,name,-1,SQLITE_STATIC);
 sqlite3_bind_blob(s,2,body,len,SQLITE_STATIC);
 int ok=sqlite3_step(s)==SQLITE_DONE;sqlite3_finalize(s);
 if(!ok)return reply(r,500,"{}");
 char result[80];snprintf(result,sizeof result,"\"%s\"",name);reply(r,200,result);
}
static void redirect_https(Req *r,void *unused){
 (void)unused;
 if(evhttp_request_get_command(r)!=EVHTTP_REQ_GET||strcmp(evhttp_request_get_uri(r),"/"))
 return reply(r,403,"{}");
 header(r,"Location",redirect_url);
 evhttp_send_reply(r,302,NULL,NULL);
}
static void route(Req *r,void *unused){
 (void)unused;
 const char *p=evhttp_request_get_uri(r);
 const char *host=evhttp_find_header(evhttp_request_get_input_headers(r),"Host");
 header(r,"X-Content-Type-Options","nosniff");
 header(r,"Cache-Control","no-store");
 char policy[768];snprintf(policy,sizeof policy,"connect-src 'self' wss://%s; default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",authority);
 header(r,"Content-Security-Policy",policy);
 if(!host||strcmp(host,authority))return reply(r,403,"{}");
 if(!strcmp(p,"/ws"))return upgrade(r);
 if(!strncmp(p,"/api/",5)){
 const char *epoch=evhttp_find_header(evhttp_request_get_input_headers(r),"X-Cache-Generation");
 header(r,"X-Cache-Generation",generation);
 if((epoch&&strcmp(epoch,generation))||(!epoch&&evhttp_request_get_command(r)==EVHTTP_REQ_POST))return reply(r,410,"{}");
 }
 const char *bid=evhttp_find_header(evhttp_request_get_input_headers(r),"X-Book");
 int book=bid?atoi(bid):1;
 sqlite3_int64 rev=0;
 sqlite3_stmt *s;
 if(!strcmp(p,"/api/notes")||!strcmp(p,"/api/leases")||!strcmp(p,"/api/rev")||!strcmp(p,"/api/push")){
 s=stmt("SELECT rev FROM books WHERE id=?");
 sqlite3_bind_int(s,1,book);
 if(sqlite3_step(s)!=SQLITE_ROW){sqlite3_finalize(s);return reply(r,404,"{}");}
 rev=sqlite3_column_int64(s,0);sqlite3_finalize(s);
 }
 if(evhttp_request_get_command(r)==EVHTTP_REQ_POST){
  const char *origin=evhttp_find_header(evhttp_request_get_input_headers(r),"Origin");
  if(!origin||strcmp(origin,origin_url)||!evhttp_find_header(evhttp_request_get_input_headers(r),"X-Yunjian"))return reply(r,403,"{}");
  struct evbuffer *buf=evhttp_request_get_input_buffer(r);
  int len=evbuffer_get_length(buf);
  const char *body=(const char*)evbuffer_pullup(buf,-1);
  if(!strcmp(p,"/api/leases"))return leases(r,book,rev,body,len);
  if(!strcmp(p,"/api/notes")||!strcmp(p,"/api/push")||!strcmp(p,"/api/upgrade")||!strcmp(p,"/api/file")){
   s=stmt("SELECT 1 FROM books WHERE id=? AND readonly=0");sqlite3_bind_int(s,1,book);
   int allowed=sqlite3_step(s)==SQLITE_ROW;sqlite3_finalize(s);
   if(!allowed)return reply(r,403,"\"公开仓库以只读方式导入\"");
  }
  if(!strcmp(p,"/api/notes"))return store(r,body,len,rev,book);
  if(!strcmp(p,"/api/git-check"))return create_book(r,-2,body,len);
  if(!strcmp(p,"/api/git-recover"))return create_book(r,-3,body,len);
  if(!strcmp(p,"/api/create"))return create_book(r,0,body,len);
  if(!strcmp(p,"/api/push")||!strcmp(p,"/api/upgrade")){
   int confirm=!strcmp(p,"/api/upgrade");
   s=stmt("SELECT legacy FROM books WHERE id=?");sqlite3_bind_int(s,1,book);
   int legacy=sqlite3_step(s)==SQLITE_ROW&&sqlite3_column_int(s,0);sqlite3_finalize(s);
   if(legacy&&!confirm)return reply(r,412,"\"请确认格式升级后再提交\"");
   if(len>600||(len&&memchr(body,0,len)))return reply(r,400,"{}");
   s=stmt("INSERT INTO pending SELECT id,rev,doc,coalesce(nullif(trim(?2),''),'手动提交'),0 FROM books WHERE id=?1 AND (pushed<rev OR legacy=1) AND url IS NOT NULL ON CONFLICT(book) DO UPDATE SET retry=0");
   sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,body?body:"",len,SQLITE_STATIC);
   if(!finish(s))return reply(r,500,"{}");
   return number(r,"queued",sqlite3_changes(db));
  }
  if(len>20*MB)return reply(r,413,"{}");
  if(!strcmp(p,"/api/file"))return asset(r,body,len);
  return reply(r,404,"{}");
 }
 if(!strcmp(p,"/api/rev")){version(r,rev);return reply(r,200,"{}");}
 if(!strcmp(p,"/api/books"))return jsonrow(r,stmt("SELECT json_group_array(json_object('id',id,'name',name,'legacy',legacy,'readonly',readonly,'url',url,'rev',rev,'pushed',pushed,'err',err,'daily',(SELECT at FROM schedule),'queued',EXISTS(SELECT 1 FROM pending WHERE book=books.id))) FROM books"));
 if(!strncmp(p,"/api/job/",9)){
  s=stmt("SELECT json_object('status',status,'id',result,'preview',CASE WHEN status='preview' THEN json(name) END) FROM jobs WHERE id=?");
  sqlite3_bind_int(s,1,atoi(p+9));return jsonrow(r,s);
 }
 if(!strcmp(p,"/api/history")){
  s=stmt("SELECT json_group_array(json_object('id',id,'at',stamp)) FROM (SELECT id,stamp FROM history WHERE book=? ORDER BY id DESC LIMIT 100)");
  sqlite3_bind_int(s,1,book);
 }else if(!strcmp(p,"/api/notes")||!strncmp(p,"/api/version/",13)){
  sqlite3_int64 id=p[5]=='n'?rev:atoll(p+13);
  version(r,id);
  if(!id)return reply(r,200,"[]");
  s=stmt(p[5]=='n'?"SELECT doc FROM books WHERE id=?1":"SELECT doc FROM history WHERE book=?1 AND id=?2");sqlite3_bind_int(s,1,book);if(p[5]!='n')sqlite3_bind_int64(s,2,id);
 }else if(!strncmp(p,"/api/file/",10)){
  s=stmt("SELECT data FROM files WHERE hash=?");sqlite3_bind_text(s,1,p+10,-1,SQLITE_STATIC);
  if(sqlite3_step(s)==SQLITE_ROW){
   struct evbuffer *b=evbuffer_new();
   evbuffer_add(b,sqlite3_column_blob(s,0),sqlite3_column_bytes(s,0));
   header(r,"Content-Disposition","attachment");
   sendbuf(r,200,"application/octet-stream",b);
  }else reply(r,404,"{}");
  sqlite3_finalize(s);return;
 }else{
  if(!strcmp(p,"/"))return file(r,"www/index.html","text/html; charset=utf-8");
  if(strlen(p)>150||strstr(p,"..")||p[0]!='/'||strspn(p+1,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.")!=strlen(p+1))return reply(r,404,"{}");
  char name[160];snprintf(name,sizeof name,"www%s",p);
  const char *ext=strrchr(name,'.');
  if(ext&&!strcmp(ext,".js"))return file(r,name,"text/javascript; charset=utf-8");
  if(ext&&!strcmp(ext,".css"))return file(r,name,"text/css");
  if(ext&&!strcmp(ext,".woff2"))return file(r,name,"font/woff2");
  return reply(r,404,"{}");
 }
 if(sqlite3_step(s)==SQLITE_ROW)reply(r,200,(const char*)sqlite3_column_text(s,0));else reply(r,404,"{}");
 sqlite3_finalize(s);
}
static struct bufferevent *tls(struct event_base *base,void *ctx){
 return bufferevent_openssl_socket_new(base,-1,SSL_new(ctx),BUFFEREVENT_SSL_ACCEPTING,BEV_OPT_CLOSE_ON_FREE);
}
#include <openssl/x509v3.h>
#include <openssl/err.h>
static SSL_CTX *load_tls(const char *name){
 SSL_CTX *ctx=SSL_CTX_new(TLS_server_method());
 X509_STORE_CTX *verify=X509_STORE_CTX_new();
 STACK_OF(X509) *chain=NULL;
 if(!ctx||!verify||!SSL_CTX_set_default_verify_paths(ctx)||
 !SSL_CTX_use_certificate_chain_file(ctx,"certs/nas.pem")||
 !SSL_CTX_use_PrivateKey_file(ctx,"certs/nas.key",SSL_FILETYPE_PEM)||
 !SSL_CTX_check_private_key(ctx))goto fail;
 X509 *leaf=SSL_CTX_get0_certificate(ctx);
 SSL_CTX_get0_chain_certs(ctx,&chain);
 if(X509_self_signed(leaf,0)!=0||X509_check_ca(leaf)!=0){
 fprintf(stderr,"A CA-issued server certificate is required.\n");goto fail;
 }
 if(!X509_STORE_CTX_init(verify,SSL_CTX_get_cert_store(ctx),leaf,chain)||
 !X509_STORE_CTX_set_purpose(verify,X509_PURPOSE_SSL_SERVER))goto fail;
 X509_VERIFY_PARAM *param=X509_STORE_CTX_get0_param(verify);
 X509_VERIFY_PARAM_set_hostflags(param,X509_CHECK_FLAG_NEVER_CHECK_SUBJECT);
 struct in_addr ip;
 if(inet_pton(AF_INET,name,&ip)==1){
 if(!X509_VERIFY_PARAM_set1_ip_asc(param,name))goto fail;
 }else if(!X509_VERIFY_PARAM_set1_host(param,name,0))goto fail;
 if(X509_verify_cert(verify)!=1){
 fprintf(stderr,"TLS %s: %s\n",name,X509_verify_cert_error_string(X509_STORE_CTX_get_error(verify)));goto fail;
 }
 X509_STORE_CTX_free(verify);return ctx;
fail:
 ERR_print_errors_fp(stderr);X509_STORE_CTX_free(verify);SSL_CTX_free(ctx);return NULL;
}
static int port_value(const char *key,int fallback){
 const char *v=getenv(key);
 if(!v)return fallback;
 if(!*v||strlen(v)>5||strspn(v,"0123456789")!=strlen(v))return -1;
 int n=atoi(v);
 return n<=65535?n:-1;
}
int main(int argc,char **argv){
 struct rlimit no_core={0,0};setrlimit(RLIMIT_CORE,&no_core);
 if(argc==2&&getenv("YJ_ASKPASS"))return askpass(getenv("YJ_ASKPASS"),argv[1]);
 if(!daily_time()){fprintf(stderr,"Invalid Git schedule\n");return 1;}
 if(argc==2&&!strcmp(argv[1],"--version")){puts(YJ_VERSION);return 0;}
 umask(0077);signal(SIGPIPE,SIG_IGN);

 const char *host=getenv("YJ_HOST");
 if(!host)host="127.0.0.1";
 struct in_addr address;
 if(inet_pton(AF_INET,host,&address)!=1||address.s_addr==INADDR_ANY){
 fprintf(stderr,"YJ_HOST must be a specific IPv4 address\n");return 1;
 }
 const char *name=getenv("YJ_NAME");
 if(!name||!*name)name=host;
 if(strlen(name)>253||strspn(name,"abcdefghijklmnopqrstuvwxyz0123456789.-")!=strlen(name))return 1;
 int https=port_value("YJ_HTTPS_PORT",10443),http=port_value("YJ_HTTP_PORT",10880);
 if(https<1||http<0||https==http){
 fprintf(stderr,"Invalid or duplicate ports: HTTPS 1-65535, HTTP 0-65535 (0 disables redirect)\n");return 1;
 }
 if(https==443)snprintf(authority,sizeof authority,"%s",name);
 else snprintf(authority,sizeof authority,"%s:%d",name,https);
 if(argc==2&&!strcmp(argv[1],"check")){
 SSL_CTX *test=load_tls(name);if(!test)return 1;
 SSL_CTX_free(test);printf("HTTPS OK https://%s/ (HTTP redirect port: %d)\n",authority,http);return 0;
 }
 const char *cache=getenv("YJ_CACHE");
 int background=argc==2&&!strcmp(argv[1],"worker");
 if(!cache||*cache!='/'||(argc!=1&&!background))return 1;
 if(setenv("TMPDIR",cache,1)||setenv("SQLITE_TMPDIR",cache,1))return 1;
 char path[4096];
 if(snprintf(path,sizeof path,"%s/notes.db",cache)>=(int)sizeof path||sqlite3_open(path,&db)!=SQLITE_OK)return 1;
 sqlite3_busy_timeout(db,5000);
 schema();
 if(background)return chdir(cache)?1:worker();
 sqlite3_stmt *token=stmt("SELECT lower(hex(randomblob(16)))");
 if(sqlite3_step(token)!=SQLITE_ROW)return 1;
 snprintf(generation,sizeof generation,"%s",sqlite3_column_text(token,0));
 sqlite3_finalize(token);

 snprintf(origin_url,sizeof origin_url,"https://%s",authority);
 snprintf(redirect_url,sizeof redirect_url,"%s/",origin_url);
 struct event_base *base=event_base_new();http_loop=base;
 SSL_CTX *ctx=load_tls(name);if(!ctx)return 1;
 for(int i=http?0:1;i<2;i++){
  struct evhttp *h=evhttp_new(base);
  if(i)evhttp_set_bevcb(h,tls,ctx);
  evhttp_set_allowed_methods(h,EVHTTP_REQ_GET|EVHTTP_REQ_POST);
  evhttp_set_max_body_size(h,20*MB);evhttp_set_timeout(h,60);
  evhttp_set_gencb(h,i?route:redirect_https,NULL);
  if(evhttp_bind_socket(h,host,i?https:http)){fprintf(stderr,"Cannot bind %s:%d\n",host,i?https:http);return 1;}
 }
 struct event *ticker=event_new(base,-1,EV_PERSIST,ws_tick,NULL);
 struct timeval interval={1,0};event_add(ticker,&interval);
 return event_base_dispatch(base);
}
