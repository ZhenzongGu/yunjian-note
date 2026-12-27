const ui=$('#booksDialog'),message=$('#bookMessage')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function gitError(x){
 return x.err==='commit'?'Git 本地提交失败':x.err?'Git 推送失败':''
}
function showError(x){
 if(x&&!x.queued){
 const status=x.pushed===x.rev?'已推送到 Git':'上次提交已推送，仍有新修改'
 if(!dirty&&['已加入推送队列','本册正在提交，请稍候'].includes($('#state').textContent))state(status)
 if(message.textContent==='已加入推送队列')message.textContent=status
 }
 const b=$('#gitError')
 b.hidden=!x?.err
 b.textContent=x?.err?gitError(x)+' · 重试':''
 b.onclick=()=>$('#manage').click()
}
setInterval(async()=>{
 if(connected||!ready||!book?.url||document.hidden)return
 try{showError((await (await request('books')).json()).find(x=>x.id===bookId))}catch{}
},6000)
async function jobResult(result){
 if(!result.job)return result.id
 const errors={unsupported:'此笔记本需要更新的云笺或包含不支持的组件，已停止导入。',invalid:'导入失败，笔记本为空、格式无效或地址不匹配。',advanced:'检查后远程提交发生变化，请重新检查。',duplicate:'此笔记本已关联或正在恢复。',asset:'附件缺失、过大或校验失败，已取消恢复。',commit:'Git 初始化提交失败，请检查 NAS Git 环境。',nonempty:'仓库非空，不能绑定。请使用没有分支和标签的空仓库。',unreachable:'仓库为空、缺少 main 分支或无法访问，请检查地址、认证方式及 Token 权限。',format:'无法识别或初始化 Git 对象格式，请检查 NAS 的 Git 是否支持 SHA-1 和 SHA-256。',denied:'首次推送失败，请检查写权限、分支保护和网络连接。',changed:'仓库状态变化，已取消绑定。',local:'NAS Git 初始化失败。'}
 for(let i=0;i<180;i++){
 await delay(1000)
 const j=await (await request('job/'+result.job)).json()
 if(j.status==='pending')continue
 if(j.status==='preview')return j.preview
 if(j.status!=='ok')throw Error(errors[j.status]||'校验失败')
 return j.id
 }
 throw Error('后台校验尚未完成，请稍后重新打开笔记本管理查看。')
 }

async function saved(){
 if(!ready)throw Error('尚未加载')
 while(busy)await delay(100)
 if(dirty)await flush()
 if(dirty)throw Error('存在未保存内容，请先重新同步')
}
async function submitGit(){
 if(working||!bookId)return
 working=true
 const tell=text=>{if(ui.open)message.textContent=text;else state(text)}
 try{
 await saved()
 const current=(await (await request('books')).json()).find(x=>x.id===bookId)
 if(!current.legacy&&current.pushed===current.rev)return tell('没有待提交的修改')
 if(current.queued&&!current.err)return tell('本册正在提交，请稍候')
 if(current.legacy&&!confirm('提交后会将此笔记本升级到新版格式，旧工具可能无法读取。原内容保留在 Git 历史中。确认升级并推送？'))return
 const msg=current.queued?'':prompt('提交「'+current.name+'」全册已保存的修改并推送到 Git。提交说明可留空。','')
 if(msg===null)return
 if(new TextEncoder().encode(msg).length>600)throw Error('说明超过 600 字节')
 await saved()
 const result=await (await request(current.legacy?'upgrade':'push',msg.trim())).json()
 tell(result.queued?'已加入推送队列':'没有待提交的修改')
 await refreshBooks()
 }catch(e){tell(e.message)}
 finally{working=false}
}
$('#commitBook').onclick=submitGit
async function refreshBooks(){
 books=await (await request('books')).json()
 if(sessionStorage.getItem('yj.cache')!==cacheGeneration){
 sessionStorage.setItem('yj.cache',cacheGeneration)
 sessionStorage.removeItem('yj.book')
 }
 book=books.find(x=>x.id===(bookId||Number(sessionStorage.getItem('yj.book'))))||books[0]||{id:0,name:'尚未打开笔记本'}
 bookId=book.id
 for(const sel of ['#new','#backup','#q','.folders','aside .label','nav'])$(sel).hidden=!bookId
 $('#activeBook').textContent=book.name
 $('.crumb').textContent=book.name+'　/'
 $('#backup').title='导出「'+book.name+'」为 PDF，不含回收站'
 const shelf=$('#shelf')
 shelf.replaceChildren()
 $('#commitBook').hidden=$('#history').hidden=!book.url||!!book.readonly
 if(book.readonly)$('#new').hidden=true
 const panel=$('#booksList');panel.replaceChildren()
 for(const x of books){
 const row=document.createElement('div')
 shelf.append(row)
 const active=x.id===bookId
 const pick=button(row,(active?'▾  ':'▸  ')+x.name,()=>active?$('#manage').click():switchBook(x.id),x.name+' · '+'Git'+' #'+x.id)
 pick.setAttribute('aria-current',String(active))
 button(row,'PDF',()=>exportBook(x),'导出「'+x.name+'」 #'+x.id+' · 导出 PDF')
 const status=x.readonly?'只读':x.url?x.err?gitError(x):x.queued?'提交中':x.legacy?'待确认升级':x.pushed===x.rev?'已同步':'待提交':'普通'
 const btn=button(panel,x.name+'　·　'+status,()=>switchBook(x.id))
 btn.classList.toggle('on',x.id===bookId)
 }
 shelf.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
 const info=$('#gitInfo')
 showError(book)
 info.replaceChildren()
 if(book.readonly){info.textContent=book.url+' · 匿名只读，可导出 PDF'}
 else if(book.url){
 info.textContent=(book.err?gitError(book)+'，请检查 NAS Git 环境及仓库权限。':'')+book.url+(book.legacy?'　旧格式仅在缓存中转换，确认升级前不会自动推送。':book.daily?'　每天 '+book.daily+' 自动提交（NAS 时间）':'　自动提交已关闭')
 if(book.legacy||book.pushed!==book.rev)button(info,book.legacy?'确认升级并提交':book.err?'重试上次提交':book.queued?'提交中…':'提交并推送',submitGit)
  }else info.textContent='请新建笔记本或从 Git 导入'
}
async function switchBook(id){
 if(working)return
 try{
 await saved()
 sessionStorage.setItem('yj.book',String(id))
 location.reload()
 }catch(e){alert(e.message)}
}
let recovering=false,checkedRepo=null
function resetCheck(){
 checkedRepo=null
 $('#repoPreview').hidden=true
 if(recovering)$('#submitBook').textContent='检查仓库'
}
const authMode=$('#gitAuth'),gitUser=$('#gitUser'),gitToken=$('#gitToken')
function updateAuth(){
 authMode.querySelector('[value=public]').disabled=!recovering
 if(!recovering&&authMode.value==='public')authMode.value='env'
 const token=authMode.value==='token'
 $('#gitLogin').hidden=!token
 gitUser.required=gitToken.required=token
 if(!token)gitToken.value=''
 resetCheck()
 message.textContent=''
}
authMode.onchange=updateAuth
gitUser.oninput=gitToken.oninput=resetCheck
ui.addEventListener('close',()=>{gitToken.value='';gitUser.value='';resetCheck()})
$('#gitUrl').oninput=()=>{
 gitToken.value=''
 if($('#gitUrl').value.trim().startsWith('git@'))authMode.value='env'
 updateAuth()
}
function bookMode(recover=false){
 const bind=recover
 recovering=recover
 updateAuth()
 $('#recoverMode').classList.toggle('on',recover)
 $('#recoveryHelp').hidden=!recover
 $('#normalHelp').hidden=recover
 binding=bind
 $('#createMode').classList.toggle('on',!bind)
 $('#bookName').disabled=bind
 $('#bookLabel').hidden=bind
 $('#gitLabel').textContent=recover?'已有云笺仓库地址（必填）':'空 Git 仓库地址（必填）'
 $('#gitUrl').required=true
 $('#submitBook').textContent=recover?'检查仓库':'校验空仓库并创建'
 resetCheck()
 message.textContent=''
}
$('#manage').onclick=async()=>{
 if(working)return
 try{await saved();await refreshBooks();$('#bookForm').reset();bookMode(false);ui.showModal()}
 catch(e){alert(e.message)}
}
$('#recoverMode').onclick=()=>bookMode(true)
$('#createMode').onclick=()=>bookMode(false)
$('#bookForm').onsubmit=async e=>{
 e.preventDefault()
 if(working)return
 const name=$('#bookName').value.trim(),url=$('#gitUrl').value.trim()
 if(!binding&&!name){message.textContent='请填写笔记本名称';return}
 if(!url){message.textContent='请填写 Git 地址';return}
 const auth={'X-YJ-Auth':authMode.value}
 if(authMode.value!=='env'&&!url.startsWith('https://')){message.textContent='请使用 HTTPS 地址';return}
 if(authMode.value==='token'){
 auth['X-YJ-User']=gitUser.value.trim()
 auth['X-YJ-Token']=gitToken.value.trim()
 }
 if(!recovering&&!confirm('确认在空仓库 '+url+' 中初始化笔记本「'+name+'」？'))return
 working=true;ui.inert=true
 let open
 try{
 await saved()
 if(recovering){
 const restore=checkedRepo?.url===url
 message.textContent=restore?'正在导入笔记本…':'正在检查 main 分支、笔记和附件…'
 const result=await (await request(restore?'git-recover':'git-check',JSON.stringify({url,name:restore?checkedRepo.commit:''}),bookId,auth)).json()
 const data=await jobResult(result)
 if(restore)open=data
 else{
 checkedRepo={...data,url}
 const panel=$('#repoPreview')
 panel.textContent=(data.legacy?'旧格式将仅在缓存中转换，首次推送需要确认。\n':'')+data.name+' · '+data.count+' 篇（含回收站）\n分支 main\n'+(authMode.value==='public'?'仅供阅读与 PDF 导出。':'导入后，后续编辑会推送到此仓库。')
 panel.hidden=false
 $('#submitBook').textContent='确认导入并关联'
 message.textContent=''
 }
 }else{
 message.textContent='正在校验仓库及写入权限…'
 const result=await (await request('create',JSON.stringify({name,url}),bookId,auth)).json()
 open=await jobResult(result)
 }
 }catch(err){resetCheck();message.textContent=err.message}
 finally{working=false;ui.inert=false}
 if(open){gitToken.value='';await switchBook(open)}
}
ui.oncancel=e=>{if(working)e.preventDefault()}
setInterval(()=>{if(!connected&&ui.open&&!working&&!binding&&!$('#bookName').value&&!$('#gitUrl').value)refreshBooks().catch(()=>{})},6000)
$('#load').onclick=async()=>{
 await $('#manage').onclick()
 if(ui.open){bookMode(true);$('#gitUrl').focus()}
}
$('#backup').onclick=()=>exportBook(book)
let printingBook=false
async function exportBook(target){
 if(printingBook)return
 printingBook=true
 const root=document.createElement('div'),urls=[],title=document.title
 root.id='pdfBook'
 function append(parent,tag,text){
 const node=document.createElement(tag)
 if(text!==undefined)node.textContent=text
 parent.append(node)
 return node
 }
 try{
 await saved()
 const all=await (await request('notes',undefined,target.id)).json()
 const pages=all.length?normalize(all).filter(n=>!n.deleted):[]
 if(!pages.length)throw Error('本册没有可导出的笔记')
 document.body.append(root)
 for(const [index,n] of pages.entries()){
 const page=append(root,'div')
 page.className='pdfNote'
 append(page,'div',[target.name,n.folder,index+1+' / '+pages.length].filter(Boolean).join('　/　')).className='kicker'
 append(page,'h1',noteTitle(n)||'未命名笔记')
 for(const b of n.blocks){
 const block=append(page,'section')
 block.className=b.type
 const tools=document.createElement('div')
 tools.className='tools'
 if(b.type==='text')block.textContent=b.value
 else if(b.type==='code'){
 const lines=append(block,'div')
 lines.className='printSource'
 for(const line of b.value.split(/\r?\n/))append(lines,'div',line||'\u00a0')
 }else if(b.type==='draw')drawing(block,tools,b)
 else if(b.type==='wave')timing(block,tools,b)
 else if(b.type==='wavedrom'){
 waveEditor(block,tools,b)
 block.querySelector('.source').remove()
 if(!block.querySelector('.wdMessage').hidden)append(block,'pre',b.value)
 }else if(['table','bus'].includes(b.type)){
 grid(block,tools,b)
 block.querySelectorAll('td:has(button)').forEach(c=>c.remove())
 block.querySelectorAll('td input').forEach(input=>input.replaceWith(input.value))
 }else if(b.type==='file'){
 append(block,'div','附件 · '+b.name)
 if(/^image\/(jpeg|png|gif|webp)$/.test(b.mime)){
 const blob=await (await request('file/'+b.hash,undefined,target.id)).blob()
 const img=append(block,'img')
 img.src=URL.createObjectURL(new Blob([blob],{type:b.mime}))
 urls.push(img.src)
 await img.decode()
 }
 }else{
 const preview=append(block,'div')
 preview.className='preview'
 await renderPreview(block,preview,b)
 }
 }
 }
 await document.fonts.ready
 document.title=target.name
 document.body.classList.add('bookPrint')
 await window.print()
 }catch(e){alert('导出 PDF 失败，'+e.message)}
 finally{
 document.body.classList.remove('bookPrint')
 document.title=title;root.remove()
 urls.forEach(url=>URL.revokeObjectURL(url))
 printingBook=false
 }
}
async function start(){
 $('article').inert=$('aside').inert=true
 $('#del').hidden=$('#history').hidden=true
 state('正在连接 NAS…')
 try{
 await refreshBooks()
 const [n,a]=bookId?await remote():[0,[]]
 rev=n;notes=a;base=clone(notes)
 note=notes.find(n=>!n.deleted);render()
 if(!bookId){
 const pane=$('#blocks')
 pane.innerHTML='<div class="welcome"><h2>打开笔记本</h2><p>从 Git 导入已有笔记，或使用空 Git 仓库新建笔记本。</p></div>'
 const box=pane.firstChild
 button(box,'从 Git 导入',()=>$('#load').click()).className='primary'
 button(box,'新建笔记本',()=>$('#manage').click())
 }
 ready=true;$('article').inert=$('aside').inert=false
 state(book.readonly?'匿名只读':'共享缓存');connect()
 }catch(e){state('无法加载 · '+e.message,true)}
}
$('#retry').onclick=()=>!ready?start():dirty?flush():location.reload()
document.body.classList.toggle('hide',mobile())
start()
