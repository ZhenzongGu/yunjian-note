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
 for(const b of n.blocks){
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
async function request(url,body,targetBook=bookId){
 const opts={cache:'no-store',signal:AbortSignal.timeout(60000),headers:{'X-Book':String(targetBook)}}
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
 throw Error(typeof detail==='string'?detail:r.status===413?'超出大小限制':'请求失败 '+r.status)
 }
 return r
}
const revision=r=>Number(r.headers.get('X-Revision'))
async function remote(){
 const r=await request('notes'),a=await r.json()
 return [revision(r),a.length?normalize(a):[]]
}
function save(){
 if(!ready)return
 dirty=true;editTime=Date.now();state('待保存');list()
 clearTimeout(timer);timer=setTimeout(flush,700)
}
function merge(other){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const result=clone(other)
 let conflict=false
 for(const local of notes){
 const orig=base.find(x=>x.id===local.id)
 if(same(local,orig))continue
 const i=result.findIndex(x=>x.id===local.id)
 if(i<0)result.unshift(local)
 else if(same(result[i],orig))result[i]=local
 else if(!same(result[i],local)){
 const copy={...result[i],id:uid(),title:result[i].title+' · 另一设备',deleted:false}
 result[i]=local;result.push(copy);conflict=true
 }
 }
 return [result,conflict]
}
async function flush(){
 if(!dirty||busy||!ready)return
 busy=true
 const snapshot=JSON.stringify(notes)
 state('保存中…')
 try{
 const r=await request('notes',snapshot)
 if(r.status===409){
 const [id,other]=await remote()
 const [result,conflict]=merge(other)
 rev=id;base=clone(other);notes=result;note=notes.find(x=>x.id===note?.id)||notes[0];render()
 if(conflict)alert('同一篇笔记有并发修改。另一版本已保留为「另一设备」副本。')
 }else{
 rev=revision(r);base=JSON.parse(snapshot);dirty=JSON.stringify(notes)!==snapshot
 if(!dirty)state('已存入缓存')
 }
 if(dirty)timer=setTimeout(flush,350)
 }catch(e){state('未保存 · '+e.message,true)}
 finally{busy=false}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
setInterval(async()=>{
 if(!ready||busy||dirty||cancelBlockDrag||document.hidden||$('dialog[open]')||Date.now()-editTime<3000)return
 if(!bookId){
 try{if((await (await request('books')).json()).length)location.reload()}catch{}
 return
 }
 const before=rev
 try{
 if(revision(await request('rev'))===before)return
 const [id,a]=await remote()
 if(dirty||busy||cancelBlockDrag||before!==rev||!a.length)return
 rev=id;base=clone(a);notes=a;note=a.find(n=>n.id===note?.id&&!n.deleted)||a.find(n=>!n.deleted)
 render();state('已同步')
 }catch{if(!dirty)state('连接中断',true)}
},7000)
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
