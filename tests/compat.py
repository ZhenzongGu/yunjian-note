import tempfile,subprocess as sp,os,pathlib,time,http.client,ssl
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t:
 os.chdir(t)
 for p in ['bin','yj.sh']:os.symlink(root/p,p)
 os.mkdir("certs")
 def run(cmd,ok=True):
  r=sp.run(cmd.split(),stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.PIPE)
  assert (r.returncode==0)==ok,(cmd,r.stderr[-400:])
  return r.stdout
 run('openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=testCA -keyout ca.key -out ca.pem')
 os.environ.update(SSL_CERT_FILE=t+'/ca.pem',YJ_CACHE=t,YJ_HOST='127.0.0.2',YJ_HTTPS_PORT='19443',YJ_HTTP_PORT='18080')
 run('openssl req -new -newkey rsa:2048 -nodes -subj /CN=test -keyout certs/nas.key -out test.csr')
 open('ext','w').write('subjectAltName=IP:127.0.0.2\n')
 run('openssl x509 -req -in test.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -extfile ext -out certs/nas.pem')
 open('yunjian.env','w').write('YJ_HOST=127.0.0.2\nYJ_HTTPS_PORT=19443\nYJ_HTTP_PORT=18080\n')
 import json
 os.mkdir('disk');os.mkdir('runtime')
 pathlib.Path('disk/keep').write_text('keep')
 os.environ.update(YJ_CACHE_DIR=t+'/disk',RUNTIME_DIRECTORY=t+'/runtime',INVOCATION_ID='test123',YJ_CACHE=t+'/runtime/current')
 run('./yj.sh check --cache-dir '+t+'/disk')
 run('./yj.sh check --cache-dir '+t+'/absent',False)
 run('./yj.sh cache-init')
 assert pathlib.Path('runtime/current').resolve().parent==pathlib.Path(t+'/disk')
 fmt=os.environ.get('TEST_FORMAT','sha1')
 run('git init --bare --object-format='+fmt+' test.git')
 pathlib.Path('cfg').write_text('[url "file://'+t+'/"]\n insteadOf = https://test.invalid/\n')
 os.environ.update(GIT_CONFIG_GLOBAL=t+'/cfg',GIT_CONFIG_NOSYSTEM='1')
 for name in ['server.c','books.h','git.h','format.h','credentials.h']:
  pathlib.Path(name).write_text((root/name).read_text().replace('"https:ssh"','"file:https"').replace('if(!ssh&&strchr(host,', 'if(!ssh&&strncmp(host,"127.0.0.2:",10)&&strchr(host,').replace('0123456789.-")]', '0123456789.:-")]'))
 if (root/'deps').is_dir():os.symlink(root/'deps','deps')
 run('bash '+str(root/'compile.sh'))
 def call(key,data=None,code=200):
  c=http.client.HTTPSConnection('127.0.0.2',19443,context=ssl.create_default_context(cafile='ca.pem'),timeout=4)
  c.request('POST' if data else 'GET','/api/'+key,json.dumps(data) if data else None,h)
  r=c.getresponse();h['X-Cache-Generation']=r.getheader('X-Cache-Generation')
  b=r.read();assert r.status==code,(key,r.status,b[:100]);return json.loads(b)
 def job(key,name=''):
  j=call(key,{'name':name,'url':addr})
  for _ in range(60):
   time.sleep(.2);r=call('job/'+str(j['job']))
   if r['status']!='pending':return r
 import hashlib
 os.environ['YJ_GIT_AUTO_COMMIT']='false'
 addr='https://test.invalid/test.git'
 def start():
  global h,p,w
  h={'Origin':'https://127.0.0.2:19443','X-Yunjian':'1'}
  p=sp.Popen(['./yunjian']);time.sleep(.5)
  w=sp.Popen(['./yunjian','worker'])
  assert call('books')==[]
 def stop():
  for proc in [w,p]:proc.terminate();proc.wait()
  run('./yj.sh cache-clean')
 def wait():
  for _ in range(60):
   if not call('books')[-1]['queued']:return
   time.sleep(.2)
  raise RuntimeError('push timeout')
 def show(path):
  return run('git --git-dir=test.git show main:'+path)
 start()
 try:
  assert job('create','test')['status']=='ok'
  wait()
  manifest=json.loads(show('manifest.json'))
  assert manifest['schema_version']==1
  assert json.loads(show('notes.json'))[0]['blocks'][0]['version']==1
 finally:stop()
 run('git clone -b main test.git fixture')
 f=pathlib.Path('fixture')
 def publish():
  run('git -C fixture add -A')
  run('git -C fixture -c user.name=test -c user.email=test@test commit -m fixture')
  run('git -C fixture push origin main')
 def head():return run('git --git-dir=test.git rev-parse main')
 def check(status):
  before=head();result=job('git-check')
  assert result['status']==status,result
  assert before==head() and call('books')==[]
  return result.get('preview')
 run('./yj.sh cache-init');start()
 try:
  checked=check('preview')
  assert not checked['legacy'] and checked['commit']==head().decode().strip()
  assert len(checked['commit'])==(64 if fmt=='sha256' else 40)
  for change in [{'schema_version':2},{'minimum_reader_version':'2.0.0'}]:
   (f/'manifest.json').write_text(json.dumps({**manifest,**change}));publish();check('unsupported')
  (f/'manifest.json').write_text('{');publish();check('invalid')
  (f/'manifest.json').write_text(json.dumps(manifest))
  doc=json.loads(show('notes.json'))
  doc[0]['blocks'][0]['version']=2
  (f/'notes.json').write_text(json.dumps(doc));publish();check('unsupported')
  doc[0]['blocks'][0]['type']='unknown'
  (f/'notes.json').write_text(json.dumps(doc));publish();check('invalid')
  (f/'manifest.json').unlink()
  asset=b'fixture data';digest=hashlib.sha256(asset).hexdigest()
  (f/'assets').mkdir(exist_ok=True)
  (f/'assets'/digest).write_bytes(asset)
  legacy=json.loads((root/'tests/v0.json').read_text())
  legacy[0]['blocks'].append(dict(type='file',name='sample',mime='text/plain',hash=digest))
  (f/'notes.json').write_text(json.dumps(legacy));publish()
  original=head()
  preview=check('preview');assert preview['legacy']
  assert job('git-recover',preview['commit'])['status']=='ok'
  notes=call('notes')
  assert all(b['version']==1 and b['cid'] for n in notes for b in n['blocks'])
  assert notes[0]['blocks'][0]['paths']==legacy[0]['blocks'][0]['paths']
  assert notes[0]['extension']==legacy[0]['extension']
  h['If-Match']='"1"'
  notes[0]['title']='changed'
  call('notes',notes)
  call('push','blocked',412)
  w.terminate();w.wait()
  w=sp.Popen(['./yunjian','worker'],env={**os.environ,'YJ_GIT_AUTO_COMMIT':'true','YJ_GIT_COMMIT_TIME':'00:00'})
  time.sleep(3)
  assert head()==original and not call('books')[0]['queued']
  call('upgrade','confirm');wait()
  assert not call('books')[0]['legacy']
  assert run('git --git-dir=test.git rev-parse main^')==original
  assert json.loads(show('manifest.json'))['created_by']=='legacy'
  assert show('assets/'+digest)==asset
  assert json.loads(show('notes.json'))==notes
 finally:stop()
 run('./yj.sh cache-init');start()
 try:assert not check('preview')['legacy']
 finally:stop()
 print('V0 migration, explicit consent, V1 round trip, unknown/future rejection OK')
 # Exercise real git-remote-https with an ephemeral authenticated backend.
 import http.server,threading,urllib.parse,base64,secrets
 password=secrets.token_hex(24)
 public=False
 class Backend(http.server.BaseHTTPRequestHandler):
  def log_message(self,*args):pass
  def do_GET(self):
   parts=urllib.parse.urlsplit(self.path)
   wanted='Basic '+base64.b64encode(('tester:'+password).encode()).decode()
   if not public and self.headers.get('Authorization')!=wanted:
    self.send_response(401);self.send_header('Content-Length','0');self.send_header('WWW-Authenticate','Basic realm="test"');self.end_headers();return
   if public:assert 'Authorization' not in self.headers
   size=self.headers.get('Content-Length','0')
   env=dict(os.environ,GIT_PROJECT_ROOT=t,GIT_HTTP_EXPORT_ALL='1',PATH_INFO=parts.path,
    QUERY_STRING=parts.query,REQUEST_METHOD=self.command,CONTENT_TYPE=self.headers.get('Content-Type',''),
    CONTENT_LENGTH=size,REMOTE_USER='tester',REMOTE_ADDR='127.0.0.2')
   raw=sp.check_output(['git','http-backend'],input=self.rfile.read(int(size)),env=env)
   headers,data=raw.split(b'\r\n\r\n',1)
   self.send_response(200)
   for line in headers.decode().splitlines():self.send_header(*line.split(': ',1))
   self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  do_POST=do_GET
 backend=http.server.ThreadingHTTPServer(('127.0.0.2',0),Backend)
 ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);ctx.load_cert_chain('certs/nas.pem','certs/nas.key')
 backend.socket=ctx.wrap_socket(backend.socket,server_side=True)
 threading.Thread(target=backend.serve_forever,daemon=True).start()
 os.environ.update(GIT_SSL_CAINFO=t+'/ca.pem',NO_PROXY='127.0.0.2',no_proxy='127.0.0.2')
 addr='https://127.0.0.2:'+str(backend.server_port)+'/private.git'
 run('git init --bare private.git')
 def authorize(value):
  h.update({'X-YJ-Auth':'token','X-YJ-User':'tester','X-YJ-Token':value})
 run('./yj.sh cache-init');start()
 try:
  authorize('wrong')
  assert job('create','private')['status']=='unreachable'
  authorize(password)
  result=job('create','private');assert result['status']=='ok',result
  h={k:v for k,v in h.items() if not k.startswith('X-YJ-')}
  wait()
  assert run('git --git-dir=private.git show main:notebook.name').strip()==b'private'
  for file in pathlib.Path('disk').rglob('*'):
   if file.is_file():assert password.encode() not in file.read_bytes()
 finally:stop()
 run('./yj.sh cache-init');start()
 try:
  authorize(password)
  preview=job('git-check')['preview']
  assert job('git-recover',preview['commit'])['status']=='ok'
  assert not call('books')[0]['readonly']
 finally:stop()
 public=True
 run('./yj.sh cache-init');start()
 try:
  h['X-YJ-Auth']='public'
  preview=job('git-check')['preview']
  assert job('git-recover',preview['commit'])['status']=='ok'
  assert call('books')[0]['readonly']
  for key in ['notes','push','upgrade','file']:call(key,'blocked',403)
 finally:stop();backend.shutdown();backend.server_close()
 print('HTTPS credentials, rejection, queued push, recovery and read-only enforcement OK')
