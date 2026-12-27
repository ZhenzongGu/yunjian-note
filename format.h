#pragma once
#define YJ_VERSION "1.1.0"
#define YJ_SCHEMA 1
#define NEW_MANIFEST "{\"format\":\"yunjian\",\"schema_version\":1,\"created_by\":\"" YJ_VERSION "\",\"last_saved_by\":\"" YJ_VERSION "\",\"minimum_reader_version\":\"1.0.0\"}"
#define LEGACY_MANIFEST "{\"format\":\"yunjian\",\"schema_version\":1,\"created_by\":\"legacy\",\"last_saved_by\":\"" YJ_VERSION "\",\"minimum_reader_version\":\"1.0.0\"}"

// One independent reader ceiling per component. Extend alongside migrations.
static int component_version(const char *type){
 static const struct {const char *type;int version;} readers[]={
 {"text",1},{"code",1},{"markdown",1},{"wave",1},{"wavedrom",1},
 {"draw",1},{"diagram",1},{"fsm",1},{"math",1},{"bus",1},{"table",1},{"file",1}};
 for(size_t i=0;i<sizeof readers/sizeof *readers;i++)
 if(!strcmp(type,readers[i].type))return readers[i].version;
 return 0;
}
static int semver(const char *s,int v[3]){
 if(!s)return 0;
 for(int i=0;i<3;i++){
 size_t n=strspn(s,"0123456789");
 if(!n||n>8||(n>1&&*s=='0'))return 0;
 v[i]=atoi(s);s+=n;
 if(i<2&&*s++!='.')return 0;
 }
 return !*s;
}
static int supported_reader(const char *s){
 int need[3],have[3];
 if(!semver(s,need)||!semver(YJ_VERSION,have))return 0;
 for(int i=0;i<3;i++)if(need[i]!=have[i])return need[i]<have[i];
 return 1;
}
static int unique_keys(const char *json,int size){
 sqlite3_stmt *q=stmt("SELECT 1 FROM json_tree(?1) WHERE typeof(key)='text' GROUP BY parent,key HAVING count(*)>1 LIMIT 1");
 sqlite3_bind_text(q,1,json,size,SQLITE_STATIC);
 int ok=sqlite3_step(q)==SQLITE_DONE;sqlite3_finalize(q);return ok;
}
static const char *read_manifest(const char *dir,char **manifest,int *legacy){
 // Only a successful empty tree lookup means V0. A broken blob must fail closed.
 FILE *f=tmpfile();if(!f)return "local";
 int rc=run_git(fileno(f),dir,(const char *const[]){"ls-tree","--name-only","HEAD","--","manifest.json",NULL});
 long length=lseek(fileno(f),0,SEEK_END);fclose(f);
 if(rc||length<0)return "invalid";
 *legacy=length==0;
 if(*legacy){*manifest=strdup(LEGACY_MANIFEST);return *manifest?NULL:"local";}
 int n=0;
 char *raw=object_data(dir,"manifest.json",65536,&n);
 if(!raw||memchr(raw,0,n)||!unique_keys(raw,n)){free(raw);return "invalid";}
 sqlite3_stmt *s=stmt("SELECT json_extract(?1,'$.schema_version'),json_extract(?1,'$.minimum_reader_version'),"
 "json_set(?1,'$.last_saved_by',?2) WHERE json_extract(?1,'$.format')='yunjian' AND json_type(?1,'$.schema_version')='integer' "
 "AND json_type(?1,'$.minimum_reader_version')='text' AND json_type(?1,'$.created_by')='text' AND length(json_extract(?1,'$.created_by'))>0 "
 "AND json_type(?1,'$.last_saved_by')='text' AND length(json_extract(?1,'$.last_saved_by'))>0");
 sqlite3_bind_text(s,1,raw,n,SQLITE_STATIC);sqlite3_bind_text(s,2,YJ_VERSION,-1,SQLITE_STATIC);
 const char *error="invalid";
 if(sqlite3_step(s)==SQLITE_ROW){
 const char *reader=(const char*)sqlite3_column_text(s,1);
 if(sqlite3_column_int64(s,0)!=YJ_SCHEMA||strlen(reader)!=(size_t)sqlite3_column_bytes(s,1)||!supported_reader(reader))error="unsupported";
 else{
 *manifest=strdup((const char*)sqlite3_column_text(s,2));
 error=*manifest?NULL:"local";
 }
 }
 sqlite3_finalize(s);free(raw);return error;
}
static int compatible_blocks(const char *doc,int n,int legacy){
 sqlite3_stmt *q=stmt("SELECT json_extract(b.value,'$.type'),json_type(b.value,'$.version'),json_extract(b.value,'$.version') "
 "FROM json_each(?1) n JOIN json_each(n.value,'$.blocks') b");
 sqlite3_bind_text(q,1,doc,n,SQLITE_STATIC);
 int rc;
 while((rc=sqlite3_step(q))==SQLITE_ROW){
 const char *type=(const char*)sqlite3_column_text(q,0),*kind=(const char*)sqlite3_column_text(q,1);
 if(!type||strlen(type)!=(size_t)sqlite3_column_bytes(q,0)||!component_version(type))break;
 if(legacy&&!kind)continue;
 if(!kind||strcmp(kind,"integer")||sqlite3_column_int64(q,2)!=component_version(type))break;
 }
 sqlite3_finalize(q);return rc==SQLITE_DONE;
}
static int migrate_v0(char **doc,int *size){
 sqlite3_stmt *s=stmt("SELECT json_group_array(json_set(n.value,'$.id',coalesce(nullif(json_extract(n.value,'$.id'),''),lower(hex(randomblob(16)))),"
 "'$.blocks',json((SELECT json_group_array(json_set(b.value,'$.version',1,'$.cid',coalesce(nullif(json_extract(b.value,'$.cid'),''),lower(hex(randomblob(16)))))) FROM json_each(n.value,'$.blocks') b)))) FROM json_each(?1) n");
 sqlite3_bind_text(s,1,*doc,*size,SQLITE_STATIC);
 char *converted=NULL;
 if(sqlite3_step(s)==SQLITE_ROW&&sqlite3_column_bytes(s,0)<=12*MB)
 converted=strdup((const char*)sqlite3_column_text(s,0));
 sqlite3_finalize(s);
 if(!converted)return 0;
 free(*doc);*doc=converted;*size=strlen(converted);return 1;
}
static int valid_ids(const char *doc,int n){
 sqlite3_stmt *s=stmt("SELECT 1 FROM json_each(?1) GROUP BY json_extract(value,'$.id') HAVING count(*)>1 OR json_type(value,'$.id') IS NOT 'text' OR length(json_extract(value,'$.id')) NOT BETWEEN 1 AND 128 "
 "UNION ALL SELECT 1 FROM json_each(?1) a,json_each(a.value,'$.blocks') b GROUP BY a.key,json_extract(b.value,'$.cid') HAVING count(*)>1 OR json_type(b.value,'$.cid') IS NOT 'text' OR length(json_extract(b.value,'$.cid')) NOT BETWEEN 1 AND 128");
 sqlite3_bind_text(s,1,doc,n,SQLITE_STATIC);
 int ok=sqlite3_step(s)==SQLITE_DONE;sqlite3_finalize(s);return ok;
}
