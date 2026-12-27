#include <sys/wait.h>
#include <errno.h>
#include <sys/resource.h>
#include <sys/file.h>
static int git_process(int trace,int output,const char *path,const char *const args[]){
 const char *cmd[40]={"/usr/bin/timeout","-k","3","45","/usr/bin/git","-c","core.hooksPath=/dev/null","-c","http.followRedirects=false","-c","http.sslVerify=true","-c","user.name=Yunjian","-c","user.email=notes@localhost",NULL};
 int i=15;for(int j=0;args[j];j++)cmd[i++]=args[j];cmd[i]=NULL;
 pid_t pid=fork();
 if(pid<0)return -1;
 if(!pid){
 if(!git_environment()||chdir(path))_exit(126);
 int fd=open("/dev/null",O_RDWR);
 if(fd<0)_exit(126);
 for(int n=0;n<3;n++)dup2(fd,n);
 if(output>=0){struct rlimit cap={20*MB,20*MB};if(setrlimit(RLIMIT_FSIZE,&cap))_exit(126);dup2(output,1);}
 if(trace>=0){
  if(dup2(trace,3)<0||fcntl(3,F_SETFD,0)<0||setenv("GIT_TRACE_PACKET","3",1))_exit(126);
  struct rlimit limit={MB,MB};if(setrlimit(RLIMIT_FSIZE,&limit))_exit(126);
 }
 execv(cmd[0],(char *const*)cmd);_exit(127);
 }
 int st;while(waitpid(pid,&st,0)<0)if(errno!=EINTR)return -1;
 return WIFEXITED(st)?WEXITSTATUS(st):-1;
}
#define run_git(...) git_process(-1,__VA_ARGS__)
#define git(dir,...) run_git(-1,dir,(const char *const[]){__VA_ARGS__,NULL})
static int write_data(const char *dir,const char *name,const void *data,int n){
 char path[200];snprintf(path,sizeof path,"%s/%s",dir,name);
 int fd=open(path,O_WRONLY|O_CREAT|O_TRUNC|O_NOFOLLOW,0600);if(fd<0)return 0;
 int ok=write(fd,data,n)==n;return close(fd)==0&&ok;
}
// Empty remotes have no OID. Read Git's capability advertisement via an
// anonymous, bounded descriptor. Never persist or expose the packet trace.
static const char *reserve(const char *dir,const char *url){
 FILE *f=tmpfile();if(!f)return "local";
 int rc=git_process(fileno(f),-1,".",(const char *const[]){"-c","protocol.version=2","ls-remote","--exit-code",url,NULL});
 rewind(f);
 char line[4096];int bits=0;
 while(fgets(line,sizeof line,f)){
  char *in=strstr(line,"< ");
  char *cap=in?strstr(in," object-format="):NULL;
  if(!cap)continue;
  cap+=15;
  int next=!strncmp(cap,"sha256",6)&&strchr(" \r\n",cap[6])?256:
           !strncmp(cap,"sha1",4)&&strchr(" \r\n",cap[4])?1:-1;
  if(next<0||(bits&&bits!=next)){bits=-1;break;}
  bits=next;
 }
 fclose(f);
 if(rc==0)return "nonempty";
 if(rc!=2)return "unreachable";
 if(bits<0)return "format";
 // Legacy servers without this capability use SHA-1.
 if(mkdir(dir,0700))return "local";
 if(git(dir,"init","-b","main",bits==256?"--object-format=sha256":"--object-format=sha1"))return "format";
 if(git(dir,"commit","--allow-empty","-m","Initialize Yunjian notebook"))return "commit";
 // Check again after initialization. The lease prevents replacing an existing main.
 if(git(dir,"ls-remote","--exit-code",url)!=2)return "changed";
 if(git(dir,"push","--force-with-lease=refs/heads/main:",url,"HEAD:refs/heads/main"))return "denied";
 return "ok";
}
static int head_id(const char *dir,char oid[65]){
 FILE *f=tmpfile();if(!f)return 0;
 int rc=run_git(fileno(f),dir,(const char *const[]){"rev-parse","--verify","HEAD",NULL});
 rewind(f);
 size_t len=fread(oid,1,65,f);
 int ok=!rc&&(len==41||len==65)&&oid[len-1]=='\n'&&fgetc(f)==EOF&&!ferror(f);
 if(ok){oid[len-1]=0;ok=strspn(oid,"0123456789abcdef")==len-1;}
 fclose(f);return ok;
}
static int marker(const char *dir,const char *uuid,const char *url){
 char data[700];int n=snprintf(data,sizeof data,"%s\n%s\n",uuid,url);
 return write_data(dir,".yunjian",data,n);
}
#include <ftw.h>
// Recovery only reads Git objects. Never check out paths from the remote.
static int discard_entry(const char *p,const struct stat *st,int type,struct FTW *walk){
 (void)st;(void)type;(void)walk;return remove(p);
}
static char *object_data(const char *dir,const char *path,int limit,int *size){
 FILE *f=tmpfile();if(!f)return NULL;
 char spec[128];snprintf(spec,sizeof spec,"HEAD:%s",path);
 int rc=run_git(fileno(f),dir,(const char *const[]){"cat-file","blob",spec,NULL});
 long n=lseek(fileno(f),0,SEEK_END);
 char *p=NULL;
 if(!rc&&n>0&&n<=limit){
 rewind(f);p=malloc(n+1);
 if(p&&fread(p,1,n,f)==(size_t)n){p[n]=0;*size=n;}
 else{free(p);p=NULL;}
 }
 fclose(f);return p;
}
#include "format.h"
static int recover_assets(const char *dir,const char *doc){
 sql("CREATE TEMP TABLE IF NOT EXISTS recovered(hash TEXT PRIMARY KEY,data BLOB); DELETE FROM recovered;");
 sqlite3_stmt *q=stmt("SELECT DISTINCT json_extract(b.value,'$.hash') FROM json_each(?1) n JOIN json_each(n.value,'$.blocks') b WHERE json_extract(b.value,'$.type')='file'");
 sqlite3_bind_text(q,1,doc,-1,SQLITE_STATIC);
 int rc,ok=1;
 while((rc=sqlite3_step(q))==SQLITE_ROW){
 const char *h=(const char*)sqlite3_column_text(q,0);
 if(!h||sqlite3_column_bytes(q,0)!=64||strspn(h,"0123456789abcdef")!=64){ok=0;break;}
 char path[80],hex[65];unsigned char digest[32];int n;
 snprintf(path,sizeof path,"assets/%s",h);
 char *blob=object_data(dir,path,20*MB,&n);
 if(!blob){ok=0;break;}
 SHA256((unsigned char*)blob,n,digest);
 for(int i=0;i<32;i++)sprintf(hex+2*i,"%02x",digest[i]);
 sqlite3_stmt *s=stmt("INSERT INTO recovered VALUES(?,?)");
 sqlite3_bind_text(s,1,h,64,SQLITE_STATIC);sqlite3_bind_blob(s,2,blob,n,SQLITE_STATIC);
 ok=finish(s)&&!strcmp(hex,h);free(blob);
 if(!ok)break;
 }
 sqlite3_finalize(q);return ok&&rc==SQLITE_DONE;
}
// Permit only an exact host/path match across the two accepted transports.
static int same_repository(char *saved,const char *url){
 if(!strcmp(saved,url))return 1;
 if(!valid_url(saved))return 0;
 if(!strncmp(saved,"git@",4)&&!strncmp(url,"https://",8)){
  *strchr(saved+4,':')='/';return !strcmp(saved+4,url+8);
 }
 if(!strncmp(saved,"https://",8)&&!strncmp(url,"git@",4)){
  *strchr(saved+8,'/')=':';return !strcmp(saved+8,url+4);
 }
 return 0;
}
static const char *recover_git(char *dir,const char *url,int jobid,int preview,const char *expected){
 if(!mkdtemp(dir))return "local";
 const char *status="local";
 int legacy=0;char *manifest=NULL;
 char oid[65],uuid[33],*meta=NULL,*doc=NULL,*name=NULL;
 int n=0,count=0;
 FILE *refs=tmpfile();if(!refs)goto done;
 int rc=run_git(fileno(refs),dir,(const char *const[]){"ls-remote","--exit-code","--refs",url,"refs/heads/main",NULL});
 rewind(refs);
 char ref[128]={0};
 int found=!rc&&fgets(ref,sizeof ref,refs)&&fgetc(refs)==EOF&&!ferror(refs);
 fclose(refs);
 if(!found){status="unreachable";goto done;}
 size_t len=strspn(ref,"0123456789abcdef");
 if((len!=40&&len!=64)||strcmp(ref+len,"\trefs/heads/main\n")){status="format";goto done;}
 if(git(dir,"init","-b","main",len==64?"--object-format=sha256":"--object-format=sha1")){status="format";goto done;}
 status="unreachable";
 if(git(dir,"-c","fetch.fsckObjects=true","fetch","--no-tags","--no-recurse-submodules",url,"refs/heads/main"))goto done;
 status="invalid";
 if(git(dir,"update-ref","refs/heads/main","FETCH_HEAD")||git(dir,"read-tree","HEAD")||!head_id(dir,oid))goto done;
 if(!preview&&strcmp(expected,oid)){status="advanced";goto done;}
 meta=object_data(dir,".yunjian",700,&n);
 if(!meta||n<=34||memchr(meta,0,n)||strspn(meta,"0123456789abcdef")!=32||meta[32]!='\n'||meta[n-1]!='\n')goto done;
 meta[n-1]=0;if(!same_repository(meta+33,url))goto done;
 memcpy(uuid,meta,32);uuid[32]=0;
 sqlite3_stmt *s=stmt("SELECT 1 FROM links WHERE uuid=?1");
 sqlite3_bind_text(s,1,uuid,-1,SQLITE_STATIC);
 int duplicate=sqlite3_step(s)!=SQLITE_DONE;sqlite3_finalize(s);
 if(duplicate){status="duplicate";goto done;}
 name=object_data(dir,"notebook.name",512,&n);
 if(!name){
 if(!git(dir,"cat-file","-e","HEAD:notebook.name"))goto done;
 const char *base=strrchr(url,'/');
 if(!base)base=strrchr(url,':');
 name=strdup(base+1);if(!name)goto done;
 n=strlen(name);if(n>4&&!strcmp(name+n-4,".git"))name[n-=4]=0;
 }
 if(!n||n>512||memchr(name,0,n))goto done;
 const char *problem=read_manifest(dir,&manifest,&legacy);
 if(problem){status=problem;goto done;}
 doc=object_data(dir,"notes.json",12*MB,&n);
 if(!doc||memchr(doc,0,n))goto done;
 s=stmt("SELECT json_array_length(?1) WHERE json_type(?1)='array' AND NOT EXISTS(SELECT 1 FROM json_each(?1) WHERE json_type(value,'$.title') IS NOT 'text' OR json_type(value,'$.blocks') IS NOT 'array')");
 sqlite3_bind_text(s,1,doc,n,SQLITE_STATIC);
 int valid=sqlite3_step(s)==SQLITE_ROW;
 if(valid)count=sqlite3_column_int(s,0);
 sqlite3_finalize(s);if(!valid||!count)goto done;
 s=stmt("SELECT 1 FROM json_each(?1) n JOIN json_each(n.value,'$.blocks') b WHERE "
 "CASE json_extract(b.value,'$.type') "
 "WHEN 'file' THEN json_type(b.value,'$.name') IS NOT 'text' OR json_type(b.value,'$.mime') IS NOT 'text' "
 "WHEN 'wave' THEN coalesce(json_extract(b.value,'$.depth'),0) NOT IN (2,4,8) OR json_type(b.value,'$.wr') IS NOT 'integer' OR json_type(b.value,'$.rd') IS NOT 'integer' "
 "WHEN 'draw' THEN json_type(b.value,'$.paths') IS NOT 'array' OR EXISTS("
 "SELECT 1 FROM json_each(b.value,'$.paths') p WHERE p.type!='array' OR coalesce(json_array_length(p.value,'$[2]'),0)=0 OR EXISTS("
 "SELECT 1 FROM json_each(p.value,'$[2]') pt WHERE pt.type!='array' OR json_array_length(pt.value)!=2 OR EXISTS("
 "SELECT 1 FROM json_each(pt.value) coord WHERE coord.type NOT IN ('integer','real') OR abs(coord.atom)>1.7976931348623157e308))) "
 "WHEN 'table' THEN coalesce(json_array_length(b.value,'$.rows'),0)=0 OR EXISTS("
 "SELECT 1 FROM json_each(b.value,'$.rows') row WHERE row.type!='array' OR json_array_length(row.value)=0 OR EXISTS("
 "SELECT 1 FROM json_each(row.value) cell WHERE cell.type!='text')) "
 "WHEN 'bus' THEN coalesce(json_array_length(b.value,'$.rows'),0)=0 OR EXISTS("
 "SELECT 1 FROM json_each(b.value,'$.rows') row WHERE row.type!='array' OR json_array_length(row.value)=0 OR EXISTS("
 "SELECT 1 FROM json_each(row.value) cell WHERE cell.type!='text')) "
 "ELSE coalesce(json_extract(b.value,'$.type'),'') NOT IN ('text','code','markdown','wavedrom','diagram','fsm','math') OR json_type(b.value,'$.value') IS NOT 'text' END LIMIT 1");
 sqlite3_bind_text(s,1,doc,n,SQLITE_STATIC);
 valid=sqlite3_step(s)==SQLITE_DONE;sqlite3_finalize(s);if(!valid)goto done;
 if(!unique_keys(doc,n))goto done;
 if(!compatible_blocks(doc,n,legacy)){status="unsupported";goto done;}
 if(legacy&&!migrate_v0(&doc,&n))goto done;
 if(!valid_ids(doc,n))goto done;
 if(!recover_assets(dir,doc)){status="asset";goto done;}
 sql("BEGIN IMMEDIATE");
 if(preview){
 s=stmt("UPDATE jobs SET name=json_object('name',?1,'commit',?2,'count',?3,'legacy',?5),status='preview' WHERE id=?4");
 sqlite3_bind_text(s,1,name,-1,SQLITE_STATIC);sqlite3_bind_text(s,2,oid,-1,SQLITE_STATIC);
 sqlite3_bind_int(s,3,count);sqlite3_bind_int(s,4,jobid);sqlite3_bind_int(s,5,legacy);
 status=finish(s)?"preview":"local";
 }else{
 s=stmt("INSERT INTO books(name,url,repo,doc,pushed,legacy,manifest,readonly) VALUES(?,?,?,?,1,?,?,?)");
 sqlite3_bind_text(s,1,name,-1,SQLITE_STATIC);sqlite3_bind_text(s,2,url,-1,SQLITE_STATIC);
 sqlite3_bind_text(s,3,dir,-1,SQLITE_STATIC);sqlite3_bind_text(s,4,doc,n,SQLITE_STATIC);sqlite3_bind_int(s,5,legacy);sqlite3_bind_text(s,6,manifest,-1,SQLITE_STATIC);sqlite3_bind_int(s,7,!strcmp(git_auth,"public"));
 int ok=finish(s);
 sqlite3_int64 id=sqlite3_last_insert_rowid(db);
 s=stmt("INSERT INTO links VALUES(?,?,?)");
 sqlite3_bind_int64(s,1,id);sqlite3_bind_text(s,2,uuid,-1,SQLITE_STATIC);sqlite3_bind_text(s,3,oid,-1,SQLITE_STATIC);
 ok=finish(s)&&ok;
 s=stmt("UPDATE jobs SET result=?,status='ok' WHERE id=?");
 sqlite3_bind_int64(s,1,id);sqlite3_bind_int(s,2,jobid);
 ok=finish(s)&&ok;
 if(ok)ok=finish(stmt("INSERT OR IGNORE INTO files SELECT hash,data FROM recovered"));
 status=ok?"ok":"local";
 }
 sql(!strcmp(status,"ok")||!strcmp(status,"preview")?"COMMIT":"ROLLBACK");
done:
 sql("DROP TABLE IF EXISTS temp.recovered");free(manifest);free(meta);free(doc);free(name);
 if(strcmp(status,"ok"))nftw(dir,discard_entry,16,FTW_DEPTH|FTW_PHYS);
 return status;
}
static int job(void){
 sqlite3_stmt *s=stmt("SELECT id,url,target,name,auth FROM jobs WHERE status='pending' ORDER BY id LIMIT 1");
 if(sqlite3_step(s)!=SQLITE_ROW){sqlite3_finalize(s);return 0;}
 int id=sqlite3_column_int(s,0);char dir[80],url[640];
 snprintf(dir,sizeof dir,"repos/job-%d",id);
 choose_login(s,4);
 int target=sqlite3_column_int(s,2);
 char expected[65];snprintf(expected,sizeof expected,"%s",sqlite3_column_text(s,3));
 snprintf(url,sizeof url,"%s",sqlite3_column_text(s,1));sqlite3_finalize(s);
 if(target==-2||target==-3){
 strcpy(dir,"repos/recovered-XXXXXX");
 const char *result=recover_git(dir,url,id,target==-2,expected);
 if(strcmp(result,"ok")&&strcmp(result,"preview")){
 s=stmt("UPDATE jobs SET status=? WHERE id=?");
 sqlite3_bind_text(s,1,result,-1,SQLITE_STATIC);sqlite3_bind_int(s,2,id);if(!finish(s))exit(1);
 }
 return 1;
 }
 const char *status=target!=0?"invalid":reserve(dir,url);
 sql("BEGIN IMMEDIATE");
 if(!strcmp(status,"ok")){
 s=stmt("INSERT INTO books(name,url,repo,manifest,doc) SELECT name,url,?1,?3,json_array(json_object('id',lower(hex(randomblob(16))),'title','','blocks',json_array(json_object('type','text','value','','version',1,'cid',lower(hex(randomblob(16))))))) FROM jobs WHERE id=?2 AND target=0");
 sqlite3_bind_text(s,1,dir,-1,SQLITE_STATIC);sqlite3_bind_int(s,2,id);sqlite3_bind_text(s,3,NEW_MANIFEST,-1,SQLITE_STATIC);
 if(!finish(s))status="local";
 else if(sqlite3_changes(db)){
 s=stmt("UPDATE jobs SET result=last_insert_rowid() WHERE id=?");sqlite3_bind_int(s,1,id);finish(s);
 }
 }
 if(!strcmp(status,"ok")){
 s=stmt("INSERT INTO links(book,uuid) SELECT result,lower(hex(randomblob(16))) FROM jobs WHERE id=?");
 sqlite3_bind_int(s,1,id);if(!finish(s))exit(1);
 }
 if(!strcmp(status,"ok")){
 s=stmt("INSERT INTO pending SELECT id,rev,doc,'初始化笔记本',0 FROM books WHERE id=(SELECT result FROM jobs WHERE id=?)");
 sqlite3_bind_int(s,1,id);if(!finish(s))exit(1);
 }
 s=stmt("UPDATE jobs SET status=? WHERE id=?");sqlite3_bind_text(s,1,status,-1,SQLITE_STATIC);sqlite3_bind_int(s,2,id);
 if(!finish(s))exit(1);
 sql("COMMIT");return 1;
}
static const char *daily_time(void){
 const char *enabled=getenv("YJ_GIT_AUTO_COMMIT"),*at=getenv("YJ_GIT_COMMIT_TIME");
 if(!at)at="23:00";
 if((enabled&&strcmp(enabled,"true")&&strcmp(enabled,"false"))||
 strlen(at)!=5||at[2]!=':'||strspn(at,"0123456789")!=2||
 strspn(at+3,"0123456789")!=2||atoi(at)>23||atoi(at+3)>59)return NULL;
 return enabled&&!strcmp(enabled,"false")?"":at;
}
static void enqueue_daily(const char *at){
 if(!*at)return;
 time_t now=time(NULL);struct tm local;
 localtime_r(&now,&local);
 char clock[6],date[12];
 strftime(clock,sizeof clock,"%H:%M",&local);
 strftime(date,sizeof date,"%Y-%m-%d",&local);
 static char seen[12];
 if(strcmp(clock,at)<0||!strcmp(seen,date))return;
 sql("BEGIN IMMEDIATE");
 sqlite3_stmt *s=stmt("UPDATE schedule SET day=?1 WHERE day<?1");
 sqlite3_bind_text(s,1,date,-1,SQLITE_STATIC);
 if(!finish(s))exit(1);
 if(sqlite3_changes(db))sql("INSERT OR IGNORE INTO pending SELECT id,rev,doc,'每日自动提交',0 FROM books WHERE readonly=0 AND legacy=0 AND pushed<rev AND url IS NOT NULL");
 sql("COMMIT");strcpy(seen,date);
}
static int sync_git(void){
 sqlite3_stmt *s=stmt("SELECT id,p.rev,url,repo,p.doc,uuid,name,p.msg,manifest,(SELECT auth FROM jobs WHERE result=p.book AND status='ok') FROM pending p JOIN books ON p.book=id JOIN links l ON l.book=id WHERE readonly=0 AND p.retry<=unixepoch() ORDER BY p.retry LIMIT 1");
 if(sqlite3_step(s)!=SQLITE_ROW){sqlite3_finalize(s);return 0;}
 choose_login(s,9);
 int id=sqlite3_column_int(s,0),rev=sqlite3_column_int(s,1);
 char *url=strdup((const char*)sqlite3_column_text(s,2)),*dir=strdup((const char*)sqlite3_column_text(s,3)),*doc=strdup((const char*)sqlite3_column_text(s,4));
 char *manifest=strdup((const char*)sqlite3_column_text(s,8));
 char *message=strdup((const char*)sqlite3_column_text(s,7));
 char *name=strdup((const char*)sqlite3_column_text(s,6));
 char uuid[33],oid[65];snprintf(uuid,sizeof uuid,"%s",sqlite3_column_text(s,5));
 sqlite3_finalize(s);
 if(!doc||!dir||!url||!name||!message||!manifest)exit(1);
 int ok=write_data(dir,"manifest.json",manifest,strlen(manifest))&&write_data(dir,"notebook.name",name,strlen(name))&&marker(dir,uuid,url)&&write_data(dir,"notes.json",doc,strlen(doc));
 s=stmt(refs);sqlite3_bind_text(s,1,doc,-1,SQLITE_STATIC);
 char folder[160];snprintf(folder,sizeof folder,"%s/assets",dir);
 if(mkdir(folder,0700)&&errno!=EEXIST)ok=0;
 int rc=0;
 while(ok&&(rc=sqlite3_step(s))==SQLITE_ROW){
 const char *hash=(const char*)sqlite3_column_text(s,0);
 ok=hash&&strlen(hash)==64&&strspn(hash,"0123456789abcdef")==64&&write_data(folder,hash,sqlite3_column_blob(s,1),sqlite3_column_bytes(s,1));
 }
 ok=ok&&rc==SQLITE_DONE;sqlite3_finalize(s);
 const char *failure="commit";
 if(ok)ok=!git(dir,"add","--ignore-removal","--","manifest.json","notebook.name",".yunjian","notes.json","assets")&&(!git(dir,"diff","--cached","--quiet")||!git(dir,"commit","-m",message))&&head_id(dir,oid);
 if(ok){failure="push";ok=!git(dir,"push",url,"HEAD:refs/heads/main");}
 sql("BEGIN IMMEDIATE");
 if(ok){
 s=stmt("UPDATE links SET oid=?1 WHERE book=?2 AND oid!=?1");sqlite3_bind_text(s,1,oid,-1,SQLITE_STATIC);sqlite3_bind_int(s,2,id);if(!finish(s))exit(1);
 if(sqlite3_changes(db)){
 s=stmt("INSERT INTO history(book,doc) VALUES(?,?)");
 sqlite3_bind_int(s,1,id);sqlite3_bind_text(s,2,doc,-1,SQLITE_STATIC);if(!finish(s))exit(1);
 s=stmt("DELETE FROM history WHERE book=?1 AND id NOT IN(SELECT id FROM history WHERE book=?1 ORDER BY id DESC LIMIT 100)");
 sqlite3_bind_int(s,1,id);finish(s);
 }
 }
 s=stmt(ok?"DELETE FROM pending WHERE book=?":"UPDATE pending SET retry=unixepoch()+300 WHERE book=?");
 sqlite3_bind_int(s,1,id);if(!finish(s))exit(1);
 s=stmt(ok?"UPDATE books SET pushed=?2,legacy=0,err='' WHERE id=?1":"UPDATE books SET err=?2 WHERE id=?1");
 sqlite3_bind_int(s,1,id);if(ok)sqlite3_bind_int(s,2,rev);else sqlite3_bind_text(s,2,failure,-1,SQLITE_STATIC);if(!finish(s))exit(1);
 sql("COMMIT");
 free(manifest);free(message);free(name);free(doc);free(dir);free(url);return 1;
}
static int worker(void){
 mkdir("repos",0700);
 int lock=open("repos/worker.lock",O_WRONLY|O_CREAT,0600);
 if(lock<0||flock(lock,LOCK_EX|LOCK_NB))return 1;
 setenv("GIT_ALLOW_PROTOCOL","https:ssh",1);
 setenv("GIT_TERMINAL_PROMPT","0",1);
 setenv("GIT_SSH_COMMAND","ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no",1);
 const char *at=daily_time();
 sqlite3_stmt *config=stmt("UPDATE schedule SET at=?");
 sqlite3_bind_text(config,1,at,-1,SQLITE_STATIC);if(!finish(config))return 1;
 for(;;){enqueue_daily(at);int active=job();if(!sync_git()&&!active)sleep(2);}
}
