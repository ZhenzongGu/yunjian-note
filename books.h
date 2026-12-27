static const char *refs="SELECT DISTINCT f.hash,f.data FROM json_each(?1) n JOIN json_each(n.value,'$.blocks') b LEFT JOIN files f ON f.hash=json_extract(b.value,'$.hash') WHERE json_extract(b.value,'$.type')='file' ORDER BY f.hash";
static void schema(void){
 sql("PRAGMA journal_mode=WAL; BEGIN IMMEDIATE;"
 "CREATE TABLE IF NOT EXISTS files(hash TEXT PRIMARY KEY,data BLOB NOT NULL);"
 "CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,doc TEXT NOT NULL DEFAULT '[]',rev INTEGER DEFAULT 1,url TEXT NOT NULL UNIQUE,repo TEXT,pushed INTEGER DEFAULT 0,legacy INTEGER NOT NULL DEFAULT 0,readonly INTEGER DEFAULT 0,manifest TEXT NOT NULL,err TEXT DEFAULT '');"
 "CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,book INTEGER,doc TEXT,stamp INTEGER DEFAULT(unixepoch()));"
 "CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,target INTEGER,name TEXT,url TEXT,auth TEXT NOT NULL DEFAULT '',status TEXT DEFAULT 'pending',result INTEGER);"
 "CREATE TABLE IF NOT EXISTS links(book INTEGER PRIMARY KEY,uuid TEXT UNIQUE,oid TEXT DEFAULT '');"
 "CREATE TABLE IF NOT EXISTS pending(book INTEGER PRIMARY KEY,rev INTEGER,doc TEXT,msg TEXT,retry INTEGER);"
 "CREATE TABLE IF NOT EXISTS schedule(day TEXT,at TEXT);"
 "INSERT INTO schedule SELECT '','23:00' WHERE NOT EXISTS(SELECT 1 FROM schedule);"
 "COMMIT;");

}
static int finish(sqlite3_stmt *s){
 int ok=sqlite3_step(s)==SQLITE_DONE;sqlite3_finalize(s);return ok;
}
static void jsonrow(Req *r,sqlite3_stmt *s){
 if(sqlite3_step(s)==SQLITE_ROW)reply(r,200,(const char*)sqlite3_column_text(s,0));else reply(r,404,"{}");
 sqlite3_finalize(s);
}
static void number(Req *r,const char *field,long long n){
 char buf[80];snprintf(buf,sizeof buf,"{\"%s\":%lld}",field,n);reply(r,200,buf);
}
static int valid_url(const char *url){
 int ssh=!strncmp(url,"git@",4);
 if(!ssh&&strncmp(url,"https://",8))return 0;
 const char *host=url+(ssh?4:8),*path=strchr(host,ssh?':':'/');
 if(!path||path==host||*host=='-'||host[strspn(host,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-")]!=*path||strstr(host,".."))return 0;
 if(!ssh&&strchr(host,':'))return 0;
 return path[1]&&path[1]!='-'&&path[1]!='/'&&strspn(path+1,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._/-")==strlen(path+1);
}
static void create_book(Req *r,int book,const char *body,int len){
 if(!body||len>2048||!len)return reply(r,400,"{}");
 sqlite3_stmt *q=stmt("SELECT trim(json_extract(?1,'$.name')),trim(json_extract(?1,'$.url'))");
 sqlite3_bind_text(q,1,body,len,SQLITE_STATIC);
 if(sqlite3_step(q)!=SQLITE_ROW||sqlite3_column_type(q,0)!=SQLITE_TEXT||sqlite3_column_type(q,1)!=SQLITE_TEXT){sqlite3_finalize(q);return reply(r,400,"{}");}
 const char *name=(const char*)sqlite3_column_text(q,0),*url=(const char*)sqlite3_column_text(q,1);

 if((book==0&&!*name)||(book==-3&&((strlen(name)!=40&&strlen(name)!=64)||strlen(name)!=(size_t)sqlite3_column_bytes(q,0)||strspn(name,"0123456789abcdef")!=strlen(name)))||strlen(name)>240||strlen(url)>600||strlen(url)!=(size_t)sqlite3_column_bytes(q,1)||!*url||!valid_url(url)){
 sqlite3_finalize(q);return reply(r,400,"\"请填写有效的名称及 HTTPS 或 git@主机:路径 格式的地址，不含密码\"");}
 sqlite3_stmt *s;
 struct evkeyvalq *h=evhttp_request_get_input_headers(r);
 const char *mode=evhttp_find_header(h,"X-YJ-Auth"),*user=evhttp_find_header(h,"X-YJ-User"),*token=evhttp_find_header(h,"X-YJ-Token");
 const char *auth="";
 Secret *secret=NULL;
 if(mode&&strcmp(mode,"env")){
  if(strncmp(url,"https://",8)){sqlite3_finalize(q);return reply(r,400,"\"请使用 HTTPS 仓库地址\"");}
  if(!strcmp(mode,"public")&&book<0)auth="public";
  else if(!strcmp(mode,"token")&&user&&*user&&strlen(user)<=128&&
          strspn(user,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_@.-+")==strlen(user)&&
          token&&*token&&strlen(token)<=1024&&strspn(token,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-.~+/=")==strlen(token)){
   secret=remember(user,token);
   if(!secret){sqlite3_finalize(q);return reply(r,503,"{}");}
   auth=secret->key;
  }else{sqlite3_finalize(q);return reply(r,400,"\"请检查认证方式、用户名和 Token\"");}
 }
 s=stmt("INSERT INTO jobs(target,name,url,auth) SELECT ?1,?2,?3,?4 WHERE NOT EXISTS(SELECT 1 FROM books WHERE url=?3 OR (id=?1 AND url IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM jobs WHERE status='pending' AND (url=?3 OR (target=?1 AND ?1>0)))");
 sqlite3_bind_int(s,1,book);sqlite3_bind_text(s,2,name,-1,SQLITE_TRANSIENT);sqlite3_bind_text(s,3,url,-1,SQLITE_TRANSIENT);
 sqlite3_bind_text(s,4,auth,-1,SQLITE_TRANSIENT);
 sqlite3_finalize(q);
 if(!finish(s)||!sqlite3_changes(db)){if(secret)forget(secret);return reply(r,422,"\"该仓库或笔记本已绑定，或正在校验\"");
 }
 if(secret){secret->job=sqlite3_last_insert_rowid(db);secret->next=vault;vault=secret;}
 number(r,"job",sqlite3_last_insert_rowid(db));
}
