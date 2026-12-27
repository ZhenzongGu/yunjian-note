let notes=[],note,rev=0,base=[],dirty=false,busy=false,timer,folder='',ready=false,editTime=0
let cacheGeneration="",bookId=0,book,books=[],binding=false,working=false
const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')
const clone=a=>JSON.parse(JSON.stringify(a))
function normalize(a,fresh=false){
 if(!Array.isArray(a)||!a.length)throw Error('空文件')
 const ids=new Set()
 for(const n of a){
 if(typeof n.title!=='string'||!Array.isArray(n.blocks))throw Error('笔记格式有误')
 if(fresh||typeof n.id!=='string'||!n.id||ids.has(n.id))n.id=uid()
 ids.add(n.id)
 if(typeof n.folder!=='string')n.folder=''
 for(const [index,b] of n.blocks.entries()){
 if(b.version!==undefined&&b.version!==1)throw Error("组件版本不兼容，请升级云笺")
 b.version??=1
 if(!b.cid)b.cid="old"+index
 if(b.type==='file'){if(!/^[0-9a-f]{64}$/.test(b.hash)||typeof b.name!=='string'||typeof b.mime!=='string')throw Error('文件格式有误')}
 else if(!Object.hasOwn(defaults,b.type))throw Error('未知内容块')
 else if(b.type==='wave'){if(![2,4,8].includes(b.depth)||![b.wr,b.rd].every(Number.isInteger))throw Error('波形有误')}
 else if(b.type==='draw'){if(!Array.isArray(b.paths)||!b.paths.every(p=>Array.isArray(p)&&Array.isArray(p[2])&&p[2].length&&p[2].every(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite))))throw Error('画板格式有误')}
 else if(['bus','table'].includes(b.type)){if(!Array.isArray(b.rows)||!b.rows.length||!b.rows.every(row=>Array.isArray(row)&&row.every(v=>typeof v==='string')))throw Error('表格有误')}
 else if(typeof b.value!=='string')throw Error('内容格式有误')
 }
 }
 return a
}
function state(s,failed=false){
 $('#state').textContent=s;$('#state').classList.toggle('error',failed);$('#retry').hidden=!failed
}
async function request(url,body,targetBook=bookId,auth={}){
 const opts={redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000),headers:{...auth,'X-Book':String(targetBook),'X-Editor':editorId}}
 if(cacheGeneration)opts.headers['X-Cache-Generation']=cacheGeneration
 if(body!==undefined)Object.assign(opts,{method:'POST',headers:{...opts.headers,'X-Yunjian':'1','If-Match':'"'+rev+'"'},body})
 const r=await fetch('/api/'+url,opts)
 if(r.status===410){
 ready=false;dirty=false;clearTimeout(timer);window.onbeforeunload=null
 location.reload()
 throw Error('服务已重启')
 }
 if(!cacheGeneration&&url==='books')cacheGeneration=r.headers.get('X-Cache-Generation')||''
 if(!r.ok&&r.status!==409){
 const detail=await r.json().catch(()=>null)
 throw Error(r.status===423?'组件已锁定，请等待其他页面结束编辑后重试':typeof detail==='string'?detail:r.status===413?'超出大小限制':'请求失败 '+r.status)
 }
 return r
}
const revision=r=>Number(r.headers.get('X-Revision'))
async function remote(){
 const r=await request('notes'),a=await r.json()
 return [revision(r),a.length?normalize(a):[]]
}
function save(){
 if(book?.readonly)return
 if(!ready)return
 ids(notes);dirty=true;editTime=Date.now();state('待保存');list()
 clearTimeout(timer);timer=setTimeout(flush,700)
}
const editorId=uid(), keyOf=(n,b)=>JSON.stringify([n.id,b.cid])
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
let locks={},activeKey='',lastTouch=0,leaseQueue=Promise.resolve(),leaseAt=0
function ids(a){
 for(const n of a)for(const b of n.blocks){if(!b.cid)b.cid=uid();b.version??=1}
}
function changedKeys(){
 const keys=[]
 for(const n of notes){
 const old=base.find(x=>x.id===n.id)
 if(!old)continue
 const map=new Map(n.blocks.map(b=>[b.cid,b]))
 for(const b of old.blocks)if(!same(b,map.get(b.cid)))keys.push(keyOf(n,b))
 }
 return keys
}
function paintLocks(){
 for(const el of document.querySelectorAll('#blocks>section')){
 const blocked=!!book?.readonly||locks[el.leaseKey]===0
 el.inert=blocked
 el.classList.toggle('occupied',blocked)
 el.classList.toggle('editing',locks[el.leaseKey]===1)
 }
}
let socket=null,connected=false,sequence=0,retryDelay=1000,seenRev=0,seenBooks=0,lastSent=0,leaving=false
const outstanding=new Map()
function sendLocks(take,release){
 const id=++sequence,ws=socket
 return new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>{ws.close();reject(Error('协作连接超时'))},6000)
 outstanding.set(id,{resolve,reject,timeout})
 lastSent=Date.now()
 ws.send(JSON.stringify({id,book:bookId,owner:editorId,generation:cacheGeneration,take,release}))
 })
}
function connect(){
 if(leaving||socket||!ready||location.protocol!=='https:')return
 const ws=socket=new WebSocket('wss://'+location.host+'/ws')
 let previous=''
 const opening=setTimeout(()=>{if(!connected)ws.close()},8000)
 ws.onopen=()=>sendLocks([],[]).catch(()=>ws.close())
 ws.onmessage=e=>{
 if(socket!==ws)return
 const [id,data]=JSON.parse(e.data)
 connected=true;retryDelay=1000;clearTimeout(opening)
 seenRev=data.rev;seenBooks=data.online
 locks=data.locks;paintLocks()
 if(data.git){
 showError(data.git)
 const status=JSON.stringify(data.git)
 if(status!==previous&&ui.open&&!working&&!binding&&!$('#bookName').value&&!$('#gitUrl').value)refreshBooks().catch(()=>{})
 previous=status
 }
 const pending=outstanding.get(id)
 if(pending){clearTimeout(pending.timeout);outstanding.delete(id);pending.resolve(data.rev)}
 if(!id||!bookId||seenRev!==rev)queueMicrotask(syncChanges)
 }
 ws.onclose=()=>{
 clearTimeout(opening)
 if(socket!==ws)return
 socket=null;connected=false
 for(const pending of outstanding.values()){clearTimeout(pending.timeout);pending.reject(Error('协作连接已断开'))}
 outstanding.clear()
 if(!leaving){
 setTimeout(connect,retryDelay)
 retryDelay=Math.min(30000,retryDelay*2)
 }
 }
}
window.addEventListener('pageshow',()=>{leaving=false;connect()})
window.addEventListener('pagehide',()=>{leaving=true;socket?.close()})
function lease(take=[],release=[]){
 const run=async()=>{
 if(connected&&socket?.readyState===WebSocket.OPEN){
 try{return await sendLocks(take,release)}catch{}
 }
 const r=await request('leases',JSON.stringify({take,release}))
 locks=await r.json();paintLocks()
 return revision(r)
 }
 leaseQueue=leaseQueue.then(run,run)
 return leaseQueue
}
function touch(e){
 const el=e.target.closest?.('#blocks>section')
 const key=el?.leaseKey||''
 if(key===activeKey&&Date.now()-lastTouch<9000){lastTouch=Date.now();return}
 const prior=activeKey
 activeKey=key;lastTouch=Date.now()
 if(key||prior)lease(key?[key]:[],prior&&!dirty&&!busy&&prior!==key?[prior]:[]).catch(()=>state('锁定失败，请检查连接',true))
}
for(const type of ['pointerdown','focusin','keydown','input'])document.addEventListener(type,touch,true)
window.addEventListener('pagehide',()=>{
 if(!bookId||dirty||busy)return
 fetch('/api/leases',{method:'POST',keepalive:true,headers:{'X-Book':String(bookId),'X-Editor':editorId,'X-Cache-Generation':cacheGeneration,'X-Yunjian':'1'},body:JSON.stringify({release:Object.keys(locks).filter(k=>locks[k])})}).catch(()=>{})
})
function reconcile(other,id,denied=new Set()){
 const result=clone(other), current=note?.id
 let conflict=false
 for(const local of notes){
 const old=base.find(x=>x.id===local.id),remote=result.find(x=>x.id===local.id)
 if(!old){if(!remote)result.unshift(local);continue}
 if(!remote)continue
 const merged=clone(remote)
 let clash=false
 for(const k of ['title','star','folder','deleted']){
 if(same(local[k],old[k]))continue
 if(!same(remote[k],old[k])&&!same(remote[k],local[k]))clash=true
 merged[k]=local[k]
 }
 if((local.deleted!==old.deleted&&!same(remote,old))||(remote.deleted!==old.deleted&&!same(local,old)))clash=true
 const byId=a=>new Map(a.blocks.map(b=>[b.cid,b]))
 const original=byId(old),left=byId(local),right=byId(remote)
 const blocks=new Map(right)
 for(const [k,b] of original){
 const l=left.get(k),r=right.get(k)
 if(same(l,b))continue
 if((!same(r,b)&&!same(l,r))||denied.has(keyOf(local,b)))clash=true
 if(l)blocks.set(k,l);else blocks.delete(k)
 }
 for(const [k,b] of left)if(!original.has(k))blocks.set(k,b)
 const order=a=>a.blocks.map(b=>b.cid).filter(k=>original.has(k)&&blocks.has(k))
 const moved=!same(order(old),order(local))
 if(moved&&!same(order(old),order(remote))&&!same(order(local),order(remote)))clash=true
 const keys=new Set(moved?[...left.keys(),...right.keys()]:[...right.keys(),...left.keys()])
 merged.blocks=[...keys].filter(k=>blocks.has(k)).map(k=>blocks.get(k))
 if(clash){
 conflict=true
 result.push({...clone(local),id:uid(),title:noteTitle(local)+' · 冲突副本',deleted:false})
 }else Object.assign(remote,merged)
 }
 rev=id;base=clone(other)
 const previous=note
 notes=result
 note=notes.find(n=>n.id===current&&!n.deleted)||notes.find(n=>!n.deleted)
 dirty=!same(notes,base)
 if(previous&&note?.id===previous.id){
 const reusable=new Map(previous.blocks.map(b=>[b.cid,b]))
 note.blocks=note.blocks.map(b=>same(reusable.get(b.cid),b)?reusable.get(b.cid):b)
 list()
 if($('#title').value!==noteTitle(note))$('#title').value=noteTitle(note)
 $('#star').textContent=note.star?'★ 已收藏':'☆ 收藏'
 $('#move').textContent='目录 / '+(note.folder||'未分类')
 renderBlocks(true)
 }else render()
 if(conflict)alert('同一组件发生并发修改。已保留其他页面的内容，本页修改另存为冲突副本。')
}
async function flush(){
 if(!dirty||busy||!ready)return
 busy=true
 try{
 const keys=changedKeys(),snapshot=JSON.stringify(notes)
 const version=await lease(keys)
 const denied=new Set(keys.filter(k=>locks[k]!==1))
 if(version!==rev||denied.size){
 const [id,a]=await remote();reconcile(a,id,denied)
 }else{
 const r=await request('notes',snapshot)
 if(r.status===409){
 const [id,a]=await remote();reconcile(a,id)
 }else{
 rev=revision(r);base=JSON.parse(snapshot);dirty=JSON.stringify(notes)!==snapshot
 }
 }
 if(!dirty)state('已存入缓存')
 else timer=setTimeout(flush,200)
 }catch(e){state('未保存 · '+e.message,true)}
 finally{busy=false}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
let polling=false
async function syncChanges(){
 if(!ready||polling||document.hidden)return
 polling=true
 try{
 if(!bookId){
 if(!working&&!$('dialog[open]')&&(connected?seenBooks:(await (await request('books')).json()).length))location.reload()
 return
 }
 if(Date.now()-lastTouch>25000||!Array.from(document.querySelectorAll('#blocks>section')).some(el=>el.leaseKey===activeKey))activeKey=''
 const release=dirty||busy?[]:Object.keys(locks).filter(k=>locks[k]&&k!==activeKey)
 const renew=activeKey&&locks[activeKey]!==0&&Date.now()-leaseAt>8000
 if(renew)leaseAt=Date.now()
 const before=rev
 const version=connected&&!renew&&!release.length?seenRev:await lease(renew?[activeKey]:[],release)
 if(before===version||busy||before!==rev||cancelBlockDrag||$('dialog[open]'))return
 const [id,a]=await remote()
 if(busy||before!==rev||cancelBlockDrag)return
 reconcile(a,id)
 if(dirty){clearTimeout(timer);timer=setTimeout(flush,200)}
 else state('已同步')
 }catch{if(!dirty)state('连接中断',true)}
 finally{polling=false}
}
setInterval(()=>{
 if(connected&&Date.now()-lastSent>14000)sendLocks([],[]).catch(()=>{})
 syncChanges()
},1000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden){connect();syncChanges()}})
// Older restored copies may have multiple generated suffixes.
function noteTitle(n){
 return (n?.title||'').replace(/(?: · 版本 [0-9]+)+$/u,'')
}
function list(){
 const nav=$('nav');nav.replaceChildren()
 $('#current').textContent=note?(noteTitle(note)||'未命名'):''
 const q=$('#q').value.toLowerCase()
 const groups=[...new Set(notes.filter(n=>!n.deleted).map(n=>n.folder).filter(Boolean))]
 const options=$('#folder')
 options.replaceChildren(new Option('全部笔记',''),new Option('☆ 收藏','*'),new Option('未分类','-'))
 groups.sort().forEach(f=>options.add(new Option(f,'f'+f)))
 options.value=folder==='trash'?'':folder
 $('#trash').classList.toggle('on',folder==='trash')
 for(const n of notes){
 if(!!n.deleted!==(folder==='trash'))continue
 if(folder==='*'&&!n.star||folder==='-'&&n.folder||folder.startsWith('f')&&n.folder!==folder.slice(1))continue
 if(q&&!JSON.stringify([noteTitle(n),n.folder,n.blocks]).toLowerCase().includes(q))continue
 const b=button(nav,'',()=>{
 if(n.deleted){
 if(confirm('恢复「'+noteTitle(n)+'」？')){n.deleted=false;folder='';save()}else return
 }
 note=n;render();if(mobile())document.body.classList.add('hide')
 })
 const icon=document.createElement('span');icon.textContent=n.star?'★':'▤'
 const title=document.createElement('b');title.textContent=b.title=noteTitle(n)||'未命名'
 b.append(icon,title);b.classList.toggle('on',n===note)
 }
 $('#count').textContent=nav.children.length
 if(!nav.children.length)nav.textContent=folder==='trash'?'回收站为空':'没有匹配的笔记'
}
function render(){
 list();$('#title').value=noteTitle(note)
 for(const selector of ['#bar','#title','.meta','#del'])$(selector).hidden=!note
 $('#star').textContent=note?.star?'★ 已收藏':'☆ 收藏'
 $('#move').textContent='目录 / '+(note?.folder||'未分类')
 renderBlocks()
 if(book?.readonly){
 for(const id of ['#bar','#del','#star','#move','#new','#history','#commitBook'])$(id).hidden=true
 $('#title').readOnly=true
 paintLocks()
 }
 if(!note)$('#blocks').innerHTML='<p class="empty">新建一篇笔记，或从回收站恢复。</p>'
 scrollTo(0,0)
}
$('#menu').onclick=()=>{document.body.classList.toggle('hide');resize()}
$('main').addEventListener('click',e=>{if(mobile()&&e.target.id!=='menu')document.body.classList.add('hide')})
$('#q').oninput=list
$('#folder').onchange=e=>{folder=e.target.value;list()}
$('#trash').onclick=()=>{folder=folder==='trash'?'':'trash';list()}
$('#star').onclick=()=>{note.star=!note.star;save();render()}
$('#move').onclick=()=>{
 const name=prompt('输入文件夹名称，留空移回未分类',note.folder)
 if(name!==null){note.folder=name.trim();folder='';save();render()}
}
$('#title').oninput=e=>{note.title=e.target.value;save()}
$('#print').onclick=()=>print()
$('#new').onclick=()=>{
 note={id:uid(),title:'',blocks:[text('')],folder:folder.startsWith('f')?folder.slice(1):''}
 notes.unshift(note);folder='';$('#q').value='';document.body.classList.toggle('hide',mobile());save();render();$('#title').focus()
}
$('#del').onclick=()=>{
 if(!confirm('移动到回收站？'))return
 note.deleted=true;note=notes.find(n=>!n.deleted);folder='';save();render()
}
function addBlock(b,target=note){
 if(!target||!notes.includes(target))return alert('笔记已切换，请重试')
 target.blocks.push(b);save()
 if(target===note){
 renderBlocks();const last=$('#blocks').lastChild
 last.scrollIntoView({block:'center'});last.querySelector('.text textarea')?.focus()
 if(labels[b.type])Array.from(last.querySelectorAll('button')).find(x=>x.textContent==='编辑')?.click()
 }
}
$('#bar').onclick=e=>{if(e.target.dataset.t)addBlock(defaults[e.target.dataset.t]())}
$('#more').onchange=e=>{
 const t=e.target.value;e.target.value=''
 if(t==='file')$('#upload').click()
 else if(t)addBlock(defaults[t]())
}
async function attach(f){
 if(!note||!f)return
 if(f.size>20*1024*1024||!f.size)return alert('请选择非空且不超过 20 MiB 的文件')
 const target=note
 try{const hash=await (await request('file',f)).json();addBlock({type:'file',hash,name:f.name,mime:f.type},target)}catch{alert('附件上传失败，请重试')}
}
$('#upload').onchange=e=>{attach(e.target.files[0]);e.target.value=''}
document.addEventListener('paste',e=>{const f=e.clipboardData.files[0];if(f&&note){e.preventDefault();attach(f)}})
$('#history').onclick=async()=>{
 try{
 const rows=await (await request('history')).json(),panel=$('#versions')
 panel.replaceChildren()
 if(!rows.length)panel.textContent='暂无同步记录'
 const target=note?.id
 for(const row of rows)button(panel,new Date(row.at*1000).toLocaleString()+'　恢复副本',async()=>{
 try{
 const a=normalize(await (await request('version/'+row.id)).json(),false)
 const old=a.find(n=>n.id===target)
 if(!old)return alert('此记录中没有当前笔记')
 note={...old,id:uid(),deleted:false,title:noteTitle(old)}
 notes.unshift(note);folder='';save();render();$('dialog').close()
 }catch{alert('此记录不可用')}
 })
 $('dialog').showModal()
 }catch{alert('读取历史失败')}
}
