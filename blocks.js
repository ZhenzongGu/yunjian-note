const defaults={
 text:()=>text(''),code:()=>code(''),wave,draw:board,
 markdown:()=>({type:'markdown',value:'## 设计说明\n\n**目标**：验证边界条件。\n\n- [ ] 仿真\n- [ ] 综合'}),
 fsm:()=>({type:'fsm',value:'stateDiagram-v2\n  [*] --> IDLE\n  IDLE --> RUN : start\n  RUN --> IDLE : done'}),
 diagram:()=>({type:'diagram',value:'flowchart LR\n  A[输入] --> B[FIFO] --> C[仲裁器] --> D[输出]\n  E[控制器] --> C'}),
 math:()=>({type:'math',value:'T_{clk} \\ge t_{cq}+t_{logic}+t_{setup}'}),
 wavedrom:()=>({type:'wavedrom',value:examples['握手总线']}),
 table:()=>({type:'table',rows:[['Bit','Field','R/W','Reset','说明'],['31:1','Reserved','RO','0','保留'],['0','ENABLE','RW','0','使能']]}),
 bus:()=>({type:'bus',rows:[['clk','0','1','0','1','0','1','0','1'],['valid','0','0','1','1','1','1','0','0'],['data','X','X','0A','0A','0B','0B','Z','Z']]})
}
const labels={table:'寄存器表',bus:'四态 / 总线',fsm:'状态机',diagram:'框图',math:'公式',markdown:'Markdown',wavedrom:'WaveDrom'}
const downloads=new Set()
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function svgDownload(panel){
 const svg=panel.querySelector('svg');if(!svg)return
 const copy=svg.cloneNode(true)
 copy.querySelectorAll('[data-row]').forEach(n=>n.remove())
 download(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}),'云笺.svg')
}
function pngDownload(panel){
 const svg=panel.querySelector('svg');if(!svg)return
 const el=svg.cloneNode(true),im=new Image()
 el.querySelectorAll('[data-row]').forEach(n=>n.remove())
 const rect=svg.getBoundingClientRect()
 const w=svg.viewBox.baseVal.width||rect.width,h=svg.viewBox.baseVal.height||rect.height
 const scale=Math.min(2,7000/w,7000/h)
 el.setAttribute('width',w*scale);el.setAttribute('height',h*scale)
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(el)],{type:'image/svg+xml'}))
 im.onload=()=>{
 const c=document.createElement('canvas');c.width=w*scale;c.height=h*scale
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height)
 URL.revokeObjectURL(url);c.toBlob(blob=>download(blob,'云笺.png'))
 }
 im.onerror=()=>{URL.revokeObjectURL(url);alert('无法导出，请使用 SVG')}
 im.src=url
}
function grid(block,tools,b){
 const bus=b.type==='bus',table=document.createElement('table'),wrap=document.createElement('div')
 const chart=document.createElement('div')
 if(bus)block.append(chart)
 function plot(){
 if(!bus)return
 const w=125+60*(b.rows[0].length-1),h=b.rows.length*42+16
 const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 let s='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" font-family="monospace" font-size="13">'
 b.rows.forEach(([name,...cells],i)=>{
 const y=i*42+28
 s+='<text x="10" y="'+(y+4)+'">'+escape(name.slice(0,13))+'</text>'
 cells.forEach((v,k)=>{
 const x=115+k*60
 const d=v==='1'?-11:v==='0'?11:0
 const old=cells[k-1],last=old==='1'?-11:old==='0'?11:0
 s+='<path stroke="#e0e6ef" d="M'+x+' '+(y-20)+'v40"/>'
 if(['0','1','Z'].includes(v))s+='<path stroke="'+(v==='Z'?'#138476':'#315ee5')+'" stroke-width="2" fill="none" d="M'+x+' '+(y+(k?last:d))+'V'+(y+d)+'h60"/>'
 else s+='<path d="M'+x+' '+y+'l6 -12h48l6 12 -6 12h-48Z" fill="'+(v==='X'?'#ffe8d7':'#e8eeff')+'" stroke="#617bac"/><text x="'+(x+30)+'" y="'+(y+4)+'" text-anchor="middle">'+escape(v.slice(0,7))+'</text>'
 })
 })
 chart.innerHTML=s+'</svg>'
 }
 wrap.className='preview';wrap.append(table);block.append(wrap)
 function redraw(){
 table.replaceChildren()
 if(bus){
 const h=table.insertRow()
 for(let i=0;i<b.rows[0].length;i++)h.insertCell().textContent=i?'T'+(i-1):'信号'
 }
 b.rows.forEach((row,j)=>{
 const tr=table.insertRow()
 row.forEach((v,i)=>{
 const cell=tr.insertCell()
 if(bus&&i){
 cell.textContent=cell.dataset.v=v
 cell.onclick=e=>{
 const values=['0','1','X','Z']
 const val=e.shiftKey||!values.includes(v)?prompt('总线数值',v):values[(values.indexOf(v)+1)%4]
 if(val!==null){row[i]=val;redraw();save()}
 }
 }else{
 const a=document.createElement('input');a.value=v;a.oninput=()=>{row[i]=a.value;plot();save()};cell.append(a)
 }
 })
 if(b.rows.length>1){
 const tools=tr.insertCell()
 if(j)button(tools,'↑',()=>{b.rows.splice(j-1,0,...b.rows.splice(j,1));redraw();save()})
 button(tools,'×',()=>{b.rows.splice(j,1);redraw();save()})
 }
 })
 plot()
 }
 if(bus){
 button(tools,'时钟',()=>{b.rows.push(b.rows[0].map((_,i)=>i?String(i%2):'clk'));redraw();save()})
 button(tools,'SVG',()=>svgDownload(chart))
 button(tools,'PNG',()=>pngDownload(chart))
 }
 button(tools,'＋行',()=>{b.rows.push(b.rows[0].map((_,i)=>bus?(i?'0':'signal'):''));redraw();save()})
 button(tools,'＋列',()=>{for(const r of b.rows)r.push(bus?'0':'');redraw();save()})
 button(tools,'－列',()=>{if(b.rows[0].length>2&&confirm('删除最后一列？')){b.rows.forEach(r=>r.pop());redraw();save()}})
 if(bus)block.insertAdjacentHTML('beforeend','<div class="hint">点击切换 0 / 1 / X / Z，按住 Shift 点击输入总线值。</div>')
 redraw()
}
const scripts={}
function library(name){
 return scripts[name]??=new Promise((resolve,reject)=>{
 const s=document.createElement('script');s.src='/'+name+'.js';s.onload=resolve;s.onerror=reject;document.head.append(s)
 })
}
let serial=0
window.addEventListener('beforeprint',()=>{
 for(const block of document.querySelectorAll('#blocks section.code,#blocks section.text')){
 const target=block.querySelector('.printSource')
 if(!target)continue
 const cm=block.querySelector('.CodeMirror')?.CodeMirror
 if(!cm){target.textContent=block.querySelector('textarea').value;continue}
 const lines=document.createDocumentFragment()
 cm.eachLine(line=>{
 const row=document.createElement('div')
 row.textContent=line.text||'\u00a0'
 lines.append(row)
 })
 target.replaceChildren(lines)
 }
})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return
 const exit=document.querySelector('.code.bigCode .codeExpand')
 if(exit){e.preventDefault();e.stopPropagation();exit.click()}
},true)
function sourceBlock(block,tools,b){
 const preview=document.createElement('div');preview.className='preview'
 const wrap=document.createElement('div');wrap.className='source'
 block.append(wrap,preview)
 const a=document.createElement('textarea');wrap.append(a);a.value=b.value
 const codeMode=b.type==='code'
 const modes={SystemVerilog:'text/x-systemverilog',Verilog:'text/x-verilog',VHDL:'vhdl',C:'text/x-csrc',Python:'python',Shell:'shell',Tcl:'tcl'}
 const cm=CodeMirror.fromTextArea(a,{lineNumbers:true,lineWrapping:!codeMode,mode:codeMode?modes[b.lang]:null,theme:codeMode?'ayu-dark':'default',tabSize:4,indentUnit:4,viewportMargin:Infinity,foldGutter:true,gutters:['CodeMirror-linenumbers','CodeMirror-foldgutter'],extraKeys:{Tab:c=>c.replaceSelection('    ')}})
 let timer
 cm.on('change',()=>{b.value=cm.getValue();save();if(!codeMode){clearTimeout(timer);timer=setTimeout(show,480)}})
 if(codeMode){
 preview.remove()
 const sel=document.createElement('select')
 Object.keys(modes).forEach(l=>sel.add(new Option(l,l,false,l===b.lang)))
 sel.onchange=()=>{b.lang=sel.value;cm.setOption('mode',modes[b.lang]);save()};tools.append(sel)
 const copy=button(tools,'复制',async()=>{try{await navigator.clipboard.writeText(b.value)}catch{cm.focus();cm.execCommand('selectAll');if(!document.execCommand('copy'))return alert('请按 Ctrl+C 复制')}
 copy.textContent='已复制';setTimeout(()=>copy.textContent='复制',1200)})
 const fold=button(tools,'折叠',()=>{wrap.hidden=!wrap.hidden;fold.textContent=wrap.hidden?'展开':'折叠';cm.refresh()})
 let priorScroll=0
 const expand=button(tools,'全屏',()=>{
 const enter=!block.classList.contains('bigCode')
 if(enter)priorScroll=scrollY
 wrap.hidden=false;fold.textContent='折叠'
 block.classList.toggle('bigCode',enter)
 expand.textContent=enter?'返回文档 · Esc':'全屏'
 expand.title=expand.textContent
 cm.refresh()
 if(enter){cm.focus();cm.scrollIntoView(cm.getCursor())}
 else{expand.focus({preventScroll:true});scrollTo(0,priorScroll)}
 })
 expand.className='codeExpand'
 cm.on('gutterClick',(c,line,gutter)=>{if(gutter!=='CodeMirror-linenumbers')return;const info=c.lineInfo(line);if(info.bgClass)c.removeLineClass(line,'background');else c.addLineClass(line,'background','lineMark')})
 return
 }
 const edit=button(tools,'编辑',()=>{wrap.hidden=!wrap.hidden;edit.textContent=wrap.hidden?'编辑':'收起源码';cm.refresh();if(!wrap.hidden)cm.focus()})
 wrap.hidden=true
 if(b.type==='markdown'){
 for(const [name,l,r] of [['标题','## ',''],['加粗','**','**'],['斜体','*','*'],['列表','- ',''],['引用','> ',''],['蓝色','<mark>','</mark>']]){
 button(tools,name,()=>{if(wrap.hidden)edit.click();cm.replaceSelection(l+(cm.getSelection()||'文字')+r);cm.focus()})
 }
 }
 if(['diagram','fsm'].includes(b.type)){
 button(tools,'SVG',()=>svgDownload(preview))
 button(tools,'PNG',()=>pngDownload(preview))
 }
 function show(){return renderPreview(block,preview,b)}
 show()
}
async function renderPreview(block,preview,b){
 if(!block.isConnected)return
 const v=b.value,id='chart'+(++serial)
 try{
 if(b.type==='markdown'){
 preview.innerHTML=DOMPurify.sanitize(marked.parse(v),{USE_PROFILES:{html:true},FORBID_TAGS:['form','style','img','video','audio','input','button','iframe'],FORBID_ATTR:['style','id','name']})
 preview.querySelectorAll('a').forEach(a=>{a.target='_blank';a.rel='noopener noreferrer'})
 }else if(b.type==='math'){
 await library('katex')
 katex.render(v,preview,{displayMode:true,trust:false,throwOnError:false,maxSize:50})
 }else{
 await library('mermaid')
 mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral',htmlLabels:false,flowchart:{htmlLabels:false}})
 const {svg}=await mermaid.render(id,v)
 if(v===b.value)preview.innerHTML=DOMPurify.sanitize(svg,{USE_PROFILES:{svg:true,svgFilters:true}})
 }
 }catch{preview.textContent='无法绘制，请点击编辑检查语法。'}
 }
function fileBlock(block,tools,b){
 const a=document.createElement('a');a.textContent='↓ '+b.name;a.href='/api/file/'+b.hash;a.download=b.name;tools.append(a)
 if(/^image\/(jpeg|png|gif|webp)$/.test(b.mime)){
 const img=new Image();img.alt=b.name;img.style.maxWidth='100%';block.append(img)
 fetch(a.href).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(bytes=>{
 if(!block.isConnected)return
 img.src=URL.createObjectURL(new Blob([bytes],{type:b.mime}));downloads.add(img.src)
 }).catch(()=>img.alt='附件读取失败')
 }
}
let cancelBlockDrag=null
function blockHandle(parent,section,tools,b,move){
 const label=labels[b.type]||({text:'正文',code:'代码',wave:'FIFO 时序',draw:'画板',file:'附件'})[b.type]
 const handle=document.createElement('button')
 handle.className='blockHandle';handle.textContent='⠿'
 handle.title='拖动调整位置 · '+label
 handle.setAttribute('aria-label','拖动'+label)
 if(b.type==='text')section.prepend(handle)
 else tools.prepend(handle)
 handle.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||cancelBlockDrag)return
 e.preventDefault()
 const from=note.blocks.indexOf(b),id=e.pointerId
 let x=e.clientX,y=e.clientY,to=from,frame,started=false
 const marker=document.createElement('div'),chip=document.createElement('div')
 marker.className='blockDrop';chip.className='blockChip';chip.textContent='⠿  '+label
 handle.setPointerCapture(id)
 function update(){
 const siblings=Array.from(parent.children).filter(n=>n!==section)
 to=siblings.findIndex(n=>{const r=n.getBoundingClientRect();return y<r.top+r.height/2})
 if(to===-1)to=siblings.length
 const rect=parent.getBoundingClientRect()
 const top=to<siblings.length?siblings[to].getBoundingClientRect().top-11:siblings.at(-1).getBoundingClientRect().bottom+11
 marker.hidden=to===from
 Object.assign(marker.style,{left:rect.left+'px',width:rect.width+'px',top:top+'px'})
 chip.style.transform='translate('+Math.min(x+14,innerWidth-130)+'px,'+Math.min(y+12,innerHeight-42)+'px)'
 }
 function tick(){
 if(!section.isConnected)return finish(false)
 const top=Math.max(72,$('#bar').getBoundingClientRect().bottom+36)
 const dy=y<top?-Math.min(22,(top-y)/4):y>innerHeight-65?Math.min(22,(y-innerHeight+65)/4):0
 if(dy)window.scrollBy(0,dy)
 update();frame=requestAnimationFrame(tick)
 }
 function escape(ev){if(ev.key==='Escape'){ev.preventDefault();finish(false)}}
 function finish(drop){
 if(cancelBlockDrag!==abort)return
 cancelBlockDrag=null;cancelAnimationFrame(frame)
 handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null
 if(handle.hasPointerCapture(id))handle.releasePointerCapture(id)
 document.removeEventListener('keydown',escape,true);window.removeEventListener('blur',abort)
 marker.remove();chip.remove();section.classList.remove('draggingBlock')
 document.body.classList.remove('movingBlock')
 if(started&&drop&&from!==to){move(to);section.scrollIntoView({block:'nearest'})}
 }
 function abort(){finish(false)}
 cancelBlockDrag=abort
 window.addEventListener('blur',abort);document.addEventListener('keydown',escape,true)
 handle.onpointermove=ev=>{
 x=ev.clientX;y=ev.clientY
 if(!started&&Math.hypot(x-e.clientX,y-e.clientY)>4){
 started=true;document.body.classList.add('movingBlock')
 section.classList.add('draggingBlock');document.body.append(marker,chip);tick()
 }
 }
 handle.onpointerup=ev=>{if(started){y=ev.clientY;update()}finish(true)}
 handle.onpointercancel=handle.onlostpointercapture=abort
 }
}
function refreshOrder(parent){
 Array.from(parent.children).forEach((section,i)=>{
 section.querySelector('.blockUp').disabled=i===0
 section.querySelector('.blockDown').disabled=i===parent.children.length-1
 section.querySelector('.blockHandle').disabled=parent.children.length<2
 })
}
function renderBlocks(incremental=false){
 cancelBlockDrag?.()
 if(!incremental)downloads.forEach(url=>URL.revokeObjectURL(url));if(!incremental)downloads.clear()
 const parent=$('#blocks')
 const keep=new Map()
 if(incremental&&note){
 for(const el of [...parent.children]){
 if(note.blocks.includes(el.model))keep.set(el.model,el)
 else el.remove()
 }
 }else parent.replaceChildren()
 if(!note)return
 note.blocks.forEach((b,i)=>{
 const old=keep.get(b)
 const block=old||document.createElement('section')
 if(parent.children[i]!==block)parent.insertBefore(block,parent.children[i]||null)
 if(old)return
 block.model=b;block.leaseKey=keyOf(note,b);block.className=b.type
 const tools=document.createElement('div');tools.className='tools';block.append(tools)
 if(['text','code'].includes(b.type))block.insertAdjacentHTML('beforeend','<div class="printSource"></div>')
 if(labels[b.type]){const strong=document.createElement('strong');strong.textContent=labels[b.type];tools.append(strong)}
 if(b.type==='text'){
 const a=document.createElement('textarea');a.rows=1;a.value=b.value;a.placeholder='写下设计思路…';block.append(a)
 a.oninput=()=>{b.value=a.value;fit(a);save()}
 fit(a)
 }else if(b.type==='draw')drawing(block,tools,b)
 else if(b.type==='wave')timing(block,tools,b)
 else if(b.type==='wavedrom')waveEditor(block,tools,b)
 else if(['table','bus'].includes(b.type))grid(block,tools,b)
 else if(b.type==='file')fileBlock(block,tools,b)
 else sourceBlock(block,tools,b)
 const index=()=>note.blocks.indexOf(b)
 const move=j=>{
 const arr=note.blocks,from=index()
 if(from<0||j===from||j>=arr.length)return
 arr.splice(from,1)
 if(j<0)block.remove()
 else{
 arr.splice(j,0,b)
 parent.insertBefore(block,parent.children[j+(j>from?1:0)]||null)
 }
 refreshOrder(parent);save()
 }
 blockHandle(parent,block,tools,b,move)
 tools.append(Object.assign(document.createElement('span'),{className:'spacer'}))
 button(tools,'↑',()=>{if(index()>0)move(index()-1)},'上移').className='blockUp'
 button(tools,'↓',()=>move(index()+1),'下移').className='blockDown'
 button(tools,'×',()=>{if(confirm('删除这个内容块？'))move(-1)},'删除内容块')
 })
 refreshOrder(parent);paintLocks()
}
