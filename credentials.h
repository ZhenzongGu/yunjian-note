#pragma once
#include <event2/listener.h>
#include <sys/un.h>
#include <sys/resource.h>
#include <openssl/rand.h>
#include <errno.h>

// Only the HTTP process owns the vault. Git gets an opaque socket name.
// The socket is abstract (Linux), restricted to the service UID, and
// disappears with its listener. No credential file or git config is written.
typedef struct { char user[129],token[1025]; } Login;
typedef struct Secret {
 struct Secret *next;
 struct evconnlistener *listener;
 char key[33];
 int job;
 Login login;
} Secret;
static Secret *vault;
static struct event_base *http_loop;
static struct sockaddr_un endpoint(const char *key){
 struct sockaddr_un a={.sun_family=AF_UNIX};
 snprintf(a.sun_path+1,sizeof a.sun_path-1,"yj-%.32s",key);
 return a;
}
static void provide(struct evconnlistener *l,evutil_socket_t fd,struct sockaddr *a,int n,void *arg){
 (void)l;(void)a;(void)n;
 Secret *s=arg;
 struct ucred peer;socklen_t len=sizeof peer;
 if(!getsockopt(fd,SOL_SOCKET,SO_PEERCRED,&peer,&len)&&peer.uid==geteuid())
  send(fd,&s->login,sizeof(Login),MSG_NOSIGNAL);
 close(fd);
}
static void forget(Secret *s){
 if(s->listener)evconnlistener_free(s->listener);
 OPENSSL_cleanse(s,sizeof *s);free(s);
}
static void sweep_logins(void){
 for(Secret **it=&vault;*it;){
  Secret *s=*it;
  sqlite3_stmt *q=stmt("SELECT 1 FROM jobs WHERE id=? AND status IN ('pending','ok')");
  sqlite3_bind_int(q,1,s->job);
  int keep=sqlite3_step(q)==SQLITE_ROW;sqlite3_finalize(q);
  if(keep)it=&s->next;
  else{*it=s->next;forget(s);}
 }
}
static Secret *remember(const char *user,const char *token){
 unsigned char nonce[16];
 if(RAND_bytes(nonce,sizeof nonce)!=1)return NULL;
 Secret *s=calloc(1,sizeof *s);if(!s)return NULL;
 for(int i=0;i<16;i++)snprintf(s->key+2*i,3,"%02x",nonce[i]);
 struct sockaddr_un a=endpoint(s->key);
 s->listener=evconnlistener_new_bind(http_loop,provide,s,LEV_OPT_CLOSE_ON_FREE|LEV_OPT_CLOSE_ON_EXEC,4,(struct sockaddr*)&a,sizeof a);
 if(!s->listener){forget(s);return NULL;}
 strcpy(s->login.user,user);strcpy(s->login.token,token);
 return s;
}
static int askpass(const char *key,const char *prompt){
 int user=!strncmp(prompt,"Username for 'https://",22);
 if(strlen(key)!=32||(!user&&strncmp(prompt,"Password for 'https://",22)))return 1;
 struct sockaddr_un a=endpoint(key);
 int fd=socket(AF_UNIX,SOCK_STREAM|SOCK_CLOEXEC,0);
 if(fd<0||connect(fd,(struct sockaddr*)&a,sizeof a))return 1;
 Login login={0};
 int ok=recv(fd,&login,sizeof login,MSG_WAITALL)==sizeof login;
 close(fd);
 if(ok)ok=puts(user?login.user:login.token)>=0;
 OPENSSL_cleanse(&login,sizeof login);return !ok;
}
// Per-job settings are applied only in the child before exec.
static char git_auth[33];
static void choose_login(sqlite3_stmt *q,int column){
 snprintf(git_auth,sizeof git_auth,"%s",sqlite3_column_text(q,column));
}
static int git_environment(void){
 if(!*git_auth)return 1;
 char path[4096];
 ssize_t n=readlink("/proc/self/exe",path,sizeof path-1);
 if(n<=0||n>=(ssize_t)sizeof path-1)return 0;
 path[n]=0;
 if(setenv("HOME","/nonexistent",1)||setenv("XDG_CONFIG_HOME","/nonexistent",1)||
    setenv("GIT_CONFIG_GLOBAL","/dev/null",1)||setenv("GIT_CONFIG_NOSYSTEM","1",1)||
    setenv("GIT_CONFIG_COUNT","0",1)||setenv("LC_ALL","C",1)||
    setenv("GIT_ASKPASS",!strcmp(git_auth,"public")?"/bin/false":path,1)||
    setenv("YJ_ASKPASS",git_auth,1))return 0;
 unsetenv("GIT_CONFIG_PARAMETERS");unsetenv("GIT_TRACE_CURL");unsetenv("GIT_CURL_VERBOSE");
 return 1;
}
