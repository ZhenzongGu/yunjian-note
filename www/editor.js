'use strict'
const $=s=>document.querySelector(s)
const {sample,toggle}=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob('AGFzbQEAAAABEAJgAn9/AX9gBX9/f39/AX8DAwIAAQUDAQARBgcBfwFBgAgLByIEBnRvZ2dsZQAABnNhbXBsZQABBF9fc3ADAAVfX21lbQIACs4BAhUAIAFBIEkEfyAAQQEgAXRzBSAACwu1AQEEfyACRQR/QQEFIARBIE8LBEBBAA8LQQAhCEEAIQcDQCAHIARNBEAgACAHdkEBcQR/IAggAkkFQQALIQYgASAHdkEBcQR/IAhBAEsFQQALIQUgCCAGaiAFayEIIAdBAWohBwwBCwsCQAJAAkACQAJAIANBAEYNACADQQFGDQEgA0ECRg0CIANBA0YNAwwECyAAIAR2QQFxDwsgASAEdkEBcQ8LIAggAkYPCyAIQQBGDwsgCAs='),v=>v.charCodeAt(0)))).exports
const key='yunjian.v1', mobile=()=>innerWidth<761
const wave=()=>({type:'wave',wr:62,rd:1984,depth:4})
const text=value=>({type:'text',value})
const code=value=>({type:'code',value,lang:'SystemVerilog'})
const board=()=>({type:'draw',paths:[]})
const demo=[
 {title:'同步 FIFO · 读写时序',blocks:[
 text('深度为 4，复位后队列为空。连续发起 5 次写入，再尝试读出 5 次。观察 full 和 empty 如何屏蔽越界请求。'),
 wave(),
 code(`// 上升沿前判断能否读写
assign push = wr_en && !full;
assign pop  = rd_en && !empty;

always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n)
        count <= '0;
    else case ({push, pop})
        2'b10: count <= count + 1'b1;
        2'b01: count <= count - 1'b1;
        default: count <= count;
    endcase
end
assign full  = (count == DEPTH);
assign empty = (count == 0);`),
 text('验证记录｜满时同拍读写，仅读有效。空时同拍读写，仅写有效。可以在下方画板补充数据通路。'),
 {type:'draw',paths:[['框','#315ee5',[[90,105],[310,215]]],['框','#315ee5',[[490,105],[710,215]]],['箭头','#138476',[[310,160],[490,160]]],['标注','#192944',[[150,168]],'写入控制'],['标注','#192944',[[558,168]],'存储阵列']]}]},
 {title:'CDC · 双触发器同步',blocks:[text('单比特电平信号跨时钟域，目标时钟域用两级触发器采样。短脉冲可能被漏采，需单独检查脉宽。'),code('always_ff @(posedge dst_clk) begin\n    sync_1 <= async_in;\n    sync_2 <= sync_1;\nend'),board()]},
 {title:'AXI · 握手检查',blocks:[text('VALID 拉高后，在 READY 到达之前保持数据和 VALID 稳定。'),code('assert property (@(posedge clk) disable iff (!rst_n)\n    valid && !ready |=> valid && $stable(data));')]}
]
function button(parent,label,action,title=label){
 const b=document.createElement('button');b.textContent=label;b.title=title;b.onclick=action;parent.append(b);return b
}
function fit(a){a.style.height='0';a.style.height=(a.scrollHeight+4)+'px'}
function resize(){document.querySelectorAll('.text textarea').forEach(fit)}
window.onresize=resize
function timing(block,tools,b){
 tools.innerHTML='<strong>同步 FIFO 时序</strong> 深度 <select><option>2</option><option>4</option><option>8</option></select>'
 const sel=tools.querySelector('select');sel.value=b.depth
 sel.onchange=()=>{b.depth=+sel.value;draw();save()}
 button(tools,'复位示例',()=>{Object.assign(b,wave());sel.value=4;draw();save()})
 button(tools,'转为 WaveDrom 副本',()=>fifoCopy(b))
 button(tools,'SVG',()=>svgDownload(panel))
 button(tools,'PNG',()=>pngDownload(panel))
 const panel=document.createElement('div');block.append(panel)
 block.insertAdjacentHTML('beforeend','<div class="hint">点击 wr_en / rd_en 方格翻转输入 · 输出为上升沿后的状态 · 每格 10 ns</div>')
 function draw(){
 let s='<svg viewBox="0 0 840 274" xmlns="http://www.w3.org/2000/svg">'
 for(let i=0;i<12;i++){
 const x=108+60*i
 s+='<path d="M'+x+' 27V267" stroke="#d9e1f0" stroke-dasharray="3 4"/><text x="'+(x+25)+'" y="19" fill="#77869e">'+i+'</text>'
 }
 ;['clk','wr_en','rd_en','full','empty','count'].forEach((name,j)=>{
 const y=45+j*40,color=['#677a99','#345ff0','#345ff0','#dc7730','#108b7e','#5b6ccc'][j]
 s+='<text x="18" y="'+(y+5)+'" fill="'+color+'">'+name+'</text>'
 let path=''
 for(let i=0;i<12;i++){
 const x=108+60*i,v=sample(b.wr,b.rd,b.depth,j-1,i)
 if(!j)path+='M'+x+' '+(y+10)+'v-20h30v20h30'
 else if(j===5)s+='<path d="M'+x+' '+y+'l5 -12h50l5 12 -5 12h-50Z" fill="#f0f3ff" stroke="'+color+'"/><text x="'+(x+26)+'" y="'+(y+5)+'" fill="'+color+'">'+v+'</text>'
 else path+=(i?'V':'M108 ')+(y+(v?-10:10))+'h60'
 }
 s+='<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.3"/>'
 })
 for(let r=0;r<2;r++)for(let i=0;i<12;i++)s+='<rect data-row="'+r+'" data-i="'+i+'" x="'+(108+i*60)+'" y="'+(65+r*40)+'" width="60" height="40"/>'
 panel.innerHTML=s+'</svg>'
 }
 panel.onclick=e=>{if(!e.target.hasAttribute('data-row'))return;const k=+e.target.dataset.row?'rd':'wr';b[k]=toggle(b[k],+e.target.dataset.i);draw();save()}
 draw()
}

// Paths retain the original [kind, stroke, points, label] layout.
// The optional fifth entry records object IDs and glued endpoints.
function drawing(block,tools,b){
 const ns='http://www.w3.org/2000/svg'
 let W=900,H=520,full=false,zoom=1,pan=null,space=false
 const outlines={
 '三角形':[[.5,0],[1,1],[0,1]],
 '直角三角':[[0,0],[1,1],[0,1]],
 '缓冲器':[[0,0],[1,.5],[0,1]],
 '倒三角':[[0,0],[1,0],[.5,1]],
 '平行四边形':[[.2,0],[1,0],[.8,1],[0,1]],
 '梯形':[[.2,0],[.8,0],[1,1],[0,1]],
 '六边形':[[.2,0],[.8,0],[1,.5],[.8,1],[.2,1],[0,.5]],
 '右箭头':[[0,.26],[.6,.26],[.6,0],[1,.5],[.6,1],[.6,.74],[0,.74]],
 '判断':[[.5,0],[1,.5],[.5,1],[0,.5]]
 }
 const palette=[['矩形','框'],['圆角','圆角'],['三角形','三角形'],['直角三角','直角三角'],['倒三角','倒三角'],['右三角','缓冲器'],['菱形','判断'],['椭圆','椭圆'],['圆形','圆形'],['六边形','六边形'],['平行四边形','平行四边形'],['梯形','梯形'],['右箭头','右箭头'],['文本','标注'],['模块','模块'],['DFF','DFF'],['MUX','MUX'],['FIFO','FIFO'],['RAM','RAM']]
 const chips=['Latch','DEMUX','AND','OR','NOT','XOR','ROM','Decoder','Encoder','Arbiter','Crossbar','Adder','Comparator']
 const colors=['#3564bd','#138376','#b56c19','#8755b2','#465673']
 const isLine=p=>['连线','总线','折线','箭头'].includes(p[0])
 const shape=p=>!isLine(p)&&p[0]!=='笔'
 const snap=n=>Math.round(n/10)*10
 const limit=(v,l,h)=>Math.max(l,Math.min(h,v))
 const copy=x=>JSON.parse(JSON.stringify(x))
 const id=p=>p[4].id
 function box(p){
 const [[x,y],[a,c]=[x,y]]=p[2]
 return [Math.min(x,a),Math.min(y,c),Math.abs(a-x),Math.abs(c-y)]
 }
 function normalizePaths(source){
 const paths=copy(source)
 for(const p of paths){
 if(!/^#[0-9a-f]{6}$/i.test(p[1]))p[1]=colors[0]
 if(typeof p[4]?.id!=='string')p[4]={id:uid()}
 const [x,y]=p[2][0]
 if(p[2].length===1&&shape(p)){
 if(p[0]==='标注'){
 const width=Math.max(50,Array.from(String(p[3])).reduce((v,c)=>v+(c.charCodeAt(0)>255?20:11),0))
 p[2]=[[x-5,y-23],[x+width+5,y+7]]
 }else p[2]=[[x-60,y-30],[x+60,y+30]]
 }
 if(shape(p)){
 const [l,t,w,h]=box(p);p[2]=[[l,t],[l+Math.max(20,w),t+Math.max(20,h)]]
 }
 }
 return b.zOrdered?paths:[...paths.filter(p=>!isLine(p)),...paths.filter(isLine)]
 }
 let items=normalizePaths(b.paths),sel=null,mode='选择',ink=colors[0],drag=null,start=null
 const undo=[],redo=[]
 const get=k=>items.find(p=>id(p)===k)
 const area=document.createElement('div');area.className='stencil'
 const left=document.createElement('div');left.className='shapes'
 const viewport=document.createElement('div');viewport.className='paper'
 const svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('width',W);svg.setAttribute('height',H)
 svg.setAttribute('font-family','Segoe UI, Microsoft YaHei, sans-serif')
 svg.tabIndex=0;svg.setAttribute('aria-label','云笺绘图画布')
 viewport.append(svg);area.append(left,viewport);block.append(area)
 const hint=document.createElement('div');hint.className='hint';block.append(hint)
 function elem(parent,tag,attr={},text){
 const el=document.createElementNS(ns,tag)
 for(const [k,v] of Object.entries(attr))el.setAttribute(k,v)
 if(text!=null)el.textContent=text
 parent.append(el);return el
 }
 function paintShape(g,kind,x,y,w,h,color,meta={}){
 const fill=/^#[0-9a-f]{6}$/i.test(meta.fill)?meta.fill:color
 const opacity=Number.isFinite(meta.opacity)?limit(meta.opacity,0,1):.09
 const style={fill,'fill-opacity':opacity,stroke:color,'stroke-width':1.8,'stroke-linejoin':'round'}
 const X=x+w,Y=y+h
 if(kind==='标注'){elem(g,'rect',{x,y,width:w,height:h,fill:'transparent'});return}
 if(kind==='椭圆'||kind==='圆形')elem(g,'ellipse',{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2,...style})
 else if(Object.hasOwn(outlines,kind))elem(g,'polygon',{points:outlines[kind].map(([u,v])=>[x+u*w,y+v*h]).join(' '),...style})
 else if(kind==='MUX'||kind==='DEMUX'){
 const s=kind==='MUX'?0:h*.2,t=h*.2-s
 elem(g,'polygon',{points:[[x,y+s],[X,y+t],[X,Y-t],[x,Y-s]].join(' '),...style})
 }else{
 elem(g,'rect',{x,y,width:w,height:h,rx:kind==='圆角'?Math.min(h/2,18):2,...style})
 const line=d=>elem(g,'path',{d,fill:'none',stroke:color,'stroke-width':1.6})
 if(kind==='DFF')line('M'+x+' '+(Y-h*.34)+'l'+w*.075+' '+h*.1+'l-'+w*.075+' '+h*.1)
 if(['FIFO','RAM','ROM'].includes(kind))line('M'+(x+w*.09)+' '+y+'v'+h+'M'+(X-w*.09)+' '+y+'v'+h)
 if(kind==='模块')line('M'+x+' '+(y+h*.22)+'h'+w)
 }
 }
 function commit(before){
 if(JSON.stringify(items)===JSON.stringify(before))return
 undo.push(before);if(undo.length>50)undo.shift();redo.length=0
 persist()
 }
 function persist(){b.zOrdered=true;b.paths=copy(items);save();layout();paint()}
 function change(fn){const prev=copy(items);fn();commit(prev)}
 function travel(from,to){
 if(!from.length||drag)return
 to.push(items);items=from.pop();sel=start=null;persist()
 }
 function setMode(m){
 mode=m;start=null
 modes.forEach(n=>n.classList.toggle('on',n.textContent===m))
 hint.textContent=m==='选择'?'拖入形状 · 双击改文字 · 拖动角点缩放 · Delete 删除 · Ctrl+D 复制':m==='笔'?'按住并拖动鼠标绘制，完成后切换到选择工具。':'依次点选起点和终点图形，移动图形时连线会跟随。双击线条可加标注。'
 svg.style.cursor=m==='选择'?'default':'crosshair';paint()
 }
 function insert(kind,x,y){
 const [w,h]=dimensions(kind)
 x=limit(snap(x-w/2),0,W-w);y=limit(snap(y-h/2),0,H-h)
 const label=kind==='标注'?'文字':Object.hasOwn(outlines,kind)||['框','圆角','椭圆','圆形'].includes(kind)?'':kind
 change(()=>{sel=uid();items.push([kind,ink,[[x,y],[x+w,y+h]],label,{id:sel}])})
 setMode('选择');svg.focus({preventScroll:true})
 }
 const sizes=document.createElement('select')
 sizes.title='新建图形尺寸'
 for(const [name,value] of [['小号',.75],['标准',1],['大号',1.5]])sizes.add(new Option('尺寸 · '+name,value,false,value===1))
 left.append(sizes)
 function dimensions(k){
 const base=k==='圆形'?[50,50]:['三角形','倒三角','直角三角','缓冲器','判断'].includes(k)?[60,50]:k==='标注'?[80,30]:[80,40]
 return base.map(d=>snap(d*Number(sizes.value)))
 }
 function auto(kind){
 if(full){
 const r=viewport.getBoundingClientRect()
 const [x,y]=pos({clientX:r.left+r.width/2,clientY:r.top+r.height/2})
 for(let i=0;i<36;i++){
 const u=x+(i%5-2)*120,v=y+(Math.floor(i/5)-2)*80
 if(u<70||u>W-70||v<50||v>H-50||Math.abs(u-x)*zoom>r.width/2-60||Math.abs(v-y)*zoom>r.height/2-40)continue
 if(!items.some(p=>shape(p)&&Math.abs(box(p)[0]+box(p)[2]/2-u)<120&&Math.abs(box(p)[1]+box(p)[3]/2-v)<80))return insert(kind,u,v)
 }
 return insert(kind,x,y)
 }
 let j=0
 while(j<25&&items.some(p=>shape(p)&&Math.abs(box(p)[0]+box(p)[2]/2-90-j%5*170)<75&&Math.abs(box(p)[1]+box(p)[3]/2-75-Math.floor(j/5)*100)<60))j++
 insert(kind,90+j%5*170,75+Math.floor(j/5)%5*100)
 }
 function paletteTitle(text){const t=document.createElement('strong');t.textContent=text;left.append(t)}
 paletteTitle('基本形状')
 for(const [name,kind] of palette){
 if(kind==='模块')paletteTitle('数字设计')
 const icon=button(left,'',()=>auto(kind),name+' · 拖动或点击添加')
 const mini=elem(icon,'svg',{viewBox:'0 0 52 32',width:44,height:28})
 const narrow=['圆形','三角形','倒三角','直角三角','缓冲器'].includes(kind)
 paintShape(mini,kind,narrow?13:5,3,narrow?26:42,26,'#456494')
 if(kind==='标注')elem(mini,'text',{x:26,y:24,'text-anchor':'middle',fill:'#456494','font-size':23},'T')
 icon.append(name);icon.draggable=true
 icon.ondragstart=e=>{e.dataTransfer.setData('application/x-yunjian',kind);e.dataTransfer.effectAllowed='copy'}
 }
 const more=document.createElement('select');more.add(new Option('更多元件',''));chips.forEach(v=>more.add(new Option(v,v)))
 more.onchange=()=>{if(more.value)auto(more.value);more.value=''};left.append(more)
 function pos(e){
 const r=svg.getBoundingClientRect()
 return [limit((e.clientX-r.left)*W/r.width,0,W),limit((e.clientY-r.top)*H/r.height,0,H)]
 }
 svg.ondragover=e=>e.preventDefault()
 svg.ondrop=e=>{e.preventDefault();const k=e.dataTransfer.getData('application/x-yunjian');if(palette.some(p=>p[1]===k))insert(k,...pos(e))}
 function remove(){
 if(!sel)return
 change(()=>{items=items.filter(p=>![id(p),p[4].from,p[4].to].includes(sel));sel=start=null})
 }
 function shift(p,dx,dy){
 const xs=p[2].map(q=>q[0]),ys=p[2].map(q=>q[1])
 let l=W,t=H,r=0,d=0
 for(let i=0;i<xs.length;i++){l=Math.min(l,xs[i]);r=Math.max(r,xs[i]);t=Math.min(t,ys[i]);d=Math.max(d,ys[i])}
 dx=limit(dx,-l,W-r);dy=limit(dy,-t,H-d)
 p[2]=p[2].map(([x,y])=>[x+dx,y+dy])
 }
 function duplicate(){
 const p=get(sel);if(!p||p[4].from)return
 change(()=>{const q=copy(p);q[4].id=uid();sel=id(q);shift(q,30,30);items.push(q)})
 }
 function rename(p){
 if(!p||p[0]==='笔')return
 const label=prompt('输入文字，可用 / 分隔多行',p[3]||'')
 if(label!==null)change(()=>p[3]=label)
 }
 const modes=['选择','连线','总线','笔'].map(m=>button(tools,m,()=>setMode(m)))
 const paintbox=document.createElement('div');paintbox.className='inks';tools.append(paintbox)
 const swatches=colors.map(c=>{
 const n=button(paintbox,'',()=>{ink=c;const p=get(sel);if(p)change(()=>{if(canFill(p))p[4].fill??=p[1];p[1]=c});paint()},'线条颜色 '+c)
 n.style.background=c;return n
 })
 const back=button(tools,'↶',()=>travel(undo,redo),'撤销')
 const forward=button(tools,'↷',()=>travel(redo,undo),'重做')
 const dupe=button(tools,'复制',duplicate)
 const del=button(tools,'删除',remove)
 function canFill(p){return !!p&&shape(p)&&p[0]!=='标注'}
 const props=document.createElement('div')
 props.className='drawProps'
 props.innerHTML='<label>填充 <input type="color" aria-label="填充颜色"></label><label>不透明度 <input type="range" min="0" max="100" aria-label="填充不透明度"><output></output></label>'
 tools.after(props)
 const fill=props.querySelector('[type=color]'),alpha=props.querySelector('[type=range]'),readout=props.querySelector('output')
 function applyFill(c,a){
 const p=get(sel)
 if(canFill(p))change(()=>{p[4].fill=c;p[4].opacity=a})
 }
 fill.onchange=()=>applyFill(fill.value,1)
 alpha.oninput=()=>{
 readout.textContent=alpha.value+'%'
 const g=[...svg.children].find(el=>el.dataset.id===sel)
 g?.firstElementChild?.setAttribute('fill-opacity',alpha.value/100)
 }
 alpha.onchange=()=>applyFill(fill.value,alpha.value/100)
 const clear=button(props,'无填充',()=>applyFill(fill.value,0))
 const layers=document.createElement('select')
 layers.title='按层级选择对象，最上方为顶层'
 layers.setAttribute('aria-label','层级列表')
 props.append(layers)
 layers.onchange=()=>{
 sel=layers.value||null
 if(sel)ink=get(sel)[1]
 setMode('选择');svg.focus({preventScroll:true})
 }
 function reorder(offset){
 const i=items.indexOf(get(sel))
 if(i<0)return
 change(()=>{const j=limit(i+offset,0,items.length-1);items.splice(j,0,...items.splice(i,1))})
 }
 const layerBtns=[['置顶',Infinity],['上移一层',1],['下移一层',-1],['置底',-Infinity]].map(([name,d])=>button(props,name,()=>reorder(d)))
 function syncProps(p){
 const active=canFill(p)
 fill.disabled=alpha.disabled=clear.disabled=!active
 fill.value=active?(p[4].fill||p[1]):'#ffffff'
 alpha.value=active?Math.round((p[4].opacity??.09)*100):0
 readout.textContent=active?alpha.value+'%':'—'
 const index=items.indexOf(p)
 layerBtns.forEach((el,i)=>el.disabled=index<0||(i<2?index===items.length-1:index===0))
 if(!drag){
 layers.replaceChildren(new Option('层级 · 选择对象',''))
 for(let i=items.length-1;i>=0;i--){
 const q=items[i]
 layers.add(new Option((i+1)+' · '+(q[3]||q[0]),id(q)))
 }
 }
 layers.value=sel||''
 }
 const corner=document.createElement('select')
 corner.title='折角样式';corner.setAttribute('aria-label',corner.title)
 corner.add(new Option('折角 · 直角','square'))
 corner.add(new Option('折角 · 圆角','round'))
 tools.append(corner)
 corner.onchange=()=>{
 const p=get(sel)
 if(p&&isLine(p))change(()=>{p[4].rounded=corner.value==='round'})
 }
 const resetLine=button(tools,'自动布线',()=>{
 const p=get(sel)
 if(!p||!isLine(p))return
 change(()=>{delete p[4].pins;delete p[4].bends})
 },'恢复自动连接点和折线')
 function output(fn){
 const out=document.createElement('div'),clean=svg.cloneNode(true)
 const [x,y,w,h]=bounds()
 clean.setAttribute('viewBox',[x,y,w,h].join(' '))
 clean.setAttribute('width',w);clean.setAttribute('height',h)
 clean.querySelectorAll('[data-ui]').forEach(e=>e.remove())
 clean.removeAttribute('style');clean.removeAttribute('tabindex')
 out.append(clean);fn(out)
 }
 button(tools,'SVG',()=>output(svgDownload))
 button(tools,'PNG',()=>output(pngDownload))
 const expand=button(tools,'全屏编辑',()=>toggle(!full),'全屏编辑 / 返回笔记')
 expand.className='expandBoard'
 tools.prepend(expand)
 const controls=document.createElement('div');controls.className='zoomTools'
 tools.after(controls)
 button(controls,'元件栏',()=>area.classList.toggle('noShapes'))
 button(controls,'−',()=>scale(zoom/1.25),'缩小')
 const percent=button(controls,'100%',()=>scale(1),'恢复原始比例')
 button(controls,'＋',()=>scale(zoom*1.25),'放大')
 button(controls,'适应图形',fitAll)
 button(controls,'整张画布',()=>fitRect([0,0,W,H]))
 const size=document.createElement('span');controls.append(size)
 function bounds(){
 let x=Infinity,y=Infinity,r=-Infinity,d=-Infinity
 for(const p of items)for(const [u,v] of isLine(p)?route(p):p[2]){
 x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);d=Math.max(d,v)
 }
 if(!Number.isFinite(x))return [0,0,900,520]
 return [x-35,y-35,Math.max(100,r-x+70),Math.max(80,d-y+70)]
 }
 function layout(){
 const [x,y,w,h]=bounds()
 W=Math.max(full?2400:900,Math.ceil((x+w)/100)*100)
 H=Math.max(full?1600:520,Math.ceil((y+h)/20)*20)
 if(!items.length&&!full){W=900;H=520}
 svg.setAttribute('viewBox','0 0 '+W+' '+H)
 svg.setAttribute('width',W);svg.setAttribute('height',H)
 svg.style.width=full?W*zoom+'px':''
 svg.style.height=full?H*zoom+'px':''
 svg.style.backgroundSize=(2000/W)+'% '+(2000/H)+'%'
 percent.textContent=Math.round(zoom*100)+'%'
 size.textContent=W+' × '+H+'　·　滚轮缩放，空格拖动或中键平移'
 }
 function scale(value,cx,cy){
 if(!full||drag)return
 const rect=viewport.getBoundingClientRect(),old=svg.getBoundingClientRect()
 cx??=rect.left+viewport.clientWidth/2;cy??=rect.top+viewport.clientHeight/2
 const u=(cx-old.left)/zoom,v=(cy-old.top)/zoom
 zoom=limit(value,.25,4);layout()
 const now=svg.getBoundingClientRect()
 viewport.scrollBy(now.left+u*zoom-cx,now.top+v*zoom-cy)
 }
 function fitRect([x,y,w,h],max=2){
 zoom=limit(Math.min((viewport.clientWidth-32)/w,(viewport.clientHeight-32)/h),.25,max)
 layout()
 viewport.scrollTo(12+(x+w/2)*zoom-viewport.clientWidth/2,12+(y+h/2)*zoom-viewport.clientHeight/2)
 }
 function fitAll(){fitRect(bounds())}
 function toggle(open){
 full=open;pan=null;space=false
 block.classList.toggle('largeBoard',open)
 expand.textContent=open?'返回笔记':'全屏编辑'
 expand.title=open?'返回笔记 (Esc)':'全屏编辑'
 area.classList.remove('noShapes')
 layout()
 if(full){if(items.length)fitRect(bounds(),1);else{zoom=1;layout();viewport.scrollTo(0,0)}}
 else{viewport.scrollTo(0,0);block.scrollIntoView({block:'center'})}
 svg.focus({preventScroll:true})
 }
 svg.ondblclick=e=>{if(e.target===svg&&!full)toggle(true)}
 viewport.addEventListener('wheel',e=>{
 if(!full)return
 e.preventDefault()
 scale(zoom*(e.deltaY<0?1.15:1/1.15),e.clientX,e.clientY)
 },{passive:false})
 viewport.addEventListener('pointerdown',e=>{
 if(!full||drag||!(space||e.button===1))return
 e.preventDefault();e.stopPropagation()
 pan=[e.clientX,e.clientY,viewport.scrollLeft,viewport.scrollTop]
 viewport.setPointerCapture(e.pointerId)
 },true)
 viewport.onpointermove=e=>{if(pan)viewport.scrollTo(pan[2]+pan[0]-e.clientX,pan[3]+pan[1]-e.clientY)}
 viewport.onlostpointercapture=()=>{pan=null}
 block.addEventListener('keydown',e=>{
 if(!full)return
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(drag){items=drag.before;drag=null}sel=null;setMode('选择');toggle(false)}
 if(e.code==='Space'&&e.target===svg){e.preventDefault();space=true}
 },true)
 block.onkeyup=e=>{if(e.code==='Space')space=false}
 svg.onblur=()=>{space=false}
 layout()
 function side(a,z){
 const [l,t,w,h]=box(a),[L,T,U,V]=box(z)
 const dx=L+U/2-l-w/2,dy=T+V/2-t-h/2
 return Math.abs(dx)-(w+U)/2>=Math.abs(dy)-(h+V)/2?(dx>=0?'R':'L'):(dy>=0?'B':'T')
 }
 function port(a,z,p){
 const s=side(a,z),vertical=s==='L'||s==='R'
 const peers=[]
 for(const line of items){
 if(!isLine(line))continue
 const other=line[4].from===id(a)?get(line[4].to):line[4].to===id(a)?get(line[4].from):null
 if(!other||side(a,other)!==s)continue
 const [x,y,w,h]=box(other)
 peers.push({line,at:vertical?y+h/2:x+w/2})
 }
 peers.sort((a,b)=>a.at-b.at)
 const n=peers.length,i=peers.findIndex(k=>k.line===p)
 const [x,y,w,h]=box(a)
 return (vertical?y:x)+(vertical?h:w)*(i+1)/(n+1)
 }
 function boundary(p,axis,offset,dir,fallback){
 const [x,y,w,h]=box(p),start=[x,y],length=[w,h],other=1-axis
 const t=limit((offset-start[other])/length[other],0,1)
 if(['椭圆','圆形'].includes(p[0]))return start[axis]+length[axis]*(.5+dir*Math.sqrt(t*(1-t)))
 if(!Object.hasOwn(outlines,p[0]))return fallback
 const points=outlines[p[0]],hits=[]
 points.forEach((a,i)=>{
 const b=points[(i+1)%points.length],delta=b[other]-a[other]
 if(!delta)return
 const f=(t-a[other])/delta
 if(f>=0&&f<=1)hits.push(a[axis]+(b[axis]-a[axis])*f)
 })
 return hits.length?start[axis]+length[axis]*(dir>0?Math.max(...hits):Math.min(...hits)):fallback
 }
 function autoRoute(p){
 const a=get(p[4].from),z=get(p[4].to)
 if(!a||!z){
 const [[x,y],[u,v]=[x,y]]=p[2]
 return p[0]==='折线'?[[x,y],[(x+u)/2,y],[(x+u)/2,v],[u,v]]:p[2]
 }
 const [l,t,w,h]=box(a),[L,T,U,V]=box(z)
 const x=l+w/2,y=t+h/2,u=L+U/2,v=T+V/2
 if(Math.abs(x-u)-(w+U)/2>=Math.abs(y-v)-(h+V)/2){
 const dir=u>=x?1:-1,s=x+dir*w/2,e=u-dir*U/2,m=(s+e)/2
 const first=port(a,z,p),last=port(z,a,p)
 return [[boundary(a,0,first,dir,s),first],[m,first],[m,last],[boundary(z,0,last,-dir,e),last]]
 }
 const dir=v>=y?1:-1,s=y+dir*h/2,e=v-dir*V/2,m=(s+e)/2
 const first=port(a,z,p),last=port(z,a,p)
 return [[first,boundary(a,1,first,dir,s)],[first,m],[last,m],[last,boundary(z,1,last,-dir,e)]]
 }
 function simplify(path){
 const out=[]
 for(const q of path){
 const prev=out.at(-1)
 if(prev&&Math.hypot(q[0]-prev[0],q[1]-prev[1])<.01)continue
 const a=out.at(-2)
 if(a&&[0,1].some(i=>a[i]===prev[i]&&prev[i]===q[i]&&(q[1-i]-prev[1-i])*(prev[1-i]-a[1-i])>=0))out.pop()
 out.push(q)
 }
 return out.length>1?out:[path[0],path.at(-1)]
 }
 function pinPoint(obj,[s,t]){
 const [x,y,w,h]=box(obj),horizontal=s==='L'||s==='R'
 const dir=s==='L'||s==='T'?-1:1
 if(horizontal){
 const v=y+h*t
 return [boundary(obj,0,v,dir,dir<0?x:x+w),v]
 }
 const u=x+w*t
 return [u,boundary(obj,1,u,dir,dir<0?y:y+h)]
 }
 function closestPin(obj,x,y){
 const [l,t,w,h]=box(obj)
 const choices=['L','R','T','B'].map(s=>{
 const ratio=s==='L'||s==='R'?(y-t)/h:(x-l)/w
 const pin=[s,limit(Math.round(ratio*20)/20,.05,.95)]
 const [a,c]=pinPoint(obj,pin)
 return {pin,d:Math.hypot(a-x,c-y)}
 })
 return choices.sort((a,b)=>a.d-b.d)[0]
 }
 function route(p){
 if(!isLine(p))return p[2]
 const m=p[4],a=get(m.from),z=get(m.to)
 if(!m.pins||!a||!z)return simplify(autoRoute(p))
 const [first,last]=m.pins,A=pinPoint(a,first),Z=pinPoint(z,last)
 const axis=s=>s==='L'||s==='R'?0:1
 const i=axis(first[0]),j=axis(last[0])
 if(m.bends?.length>=2){
 const bends=m.bends.map(q=>q.slice())
 bends[0][1-i]=A[1-i];bends.at(-1)[1-j]=Z[1-j]
 return simplify([A,...bends,Z])
 }
 const lead=(q,s)=>{const u=q.slice();u[axis(s)]+=s==='L'||s==='T'?-16:16;return u}
 const B=lead(A,first[0]),Y=lead(Z,last[0])
 if(i!==j){
 const corner=B.slice();corner[i]=Y[i]
 if((corner[i]-B[i])*(B[i]-A[i])>=0&&(corner[j]-Y[j])*(Y[j]-Z[j])>=0)return [A,corner,Z]
 const k=Y.slice();k[i]=B[i]
 return simplify([A,B,k,Y,Z])
 }
 const m1=A.slice(),m2=Z.slice()
 const left=B[i]-A[i],right=Y[i]-Z[i]
 if(left*right>0)m1[i]=m2[i]=left>0?Math.max(B[i],Y[i]):Math.min(B[i],Y[i])
 else if((Y[i]-B[i])*left<0){
 const c=B.slice(),d=Y.slice()
 c[1-i]=d[1-i]=Math.max(8,Math.min(A[1-i],Z[1-i])-45)
 return simplify([A,B,c,d,Y,Z])
 }else m1[i]=m2[i]=(A[i]+Z[i])/2
 return simplify([A,m1,m2,Z])
 }
 function lineGrab(p,x,y,target){
 const path=route(p),m=p[4],a=get(m.from),z=get(m.to)
 const pins=m.pins?copy(m.pins):a&&z?[closestPin(a,...path[0]).pin,closestPin(z,...path.at(-1)).pin]:null
 let k=0,best=Infinity
 for(let i=0;i<path.length-1;i++){
 const [u,v]=path[i],[r,s]=path[i+1]
 const dist=Math.hypot(x-limit(x,Math.min(u,r),Math.max(u,r)),y-limit(y,Math.min(v,s),Math.max(v,s)))
 if(dist<best){best=dist;k=i}
 }
 return {path,pins,k:target.segment===undefined?k:+target.segment,end:target.end}
 }
 function adjust(p,grab,x,y){
 const {path,pins,k,end}=grab,m=p[4]
 if(end!==undefined){
 if(!pins){p[2][+end?p[2].length-1:0]=[x,y];return}
 const key=+end?'to':'from',opposite=+end?'from':'to'
 let choice
 for(const obj of items){
 if(!shape(obj)||id(obj)===m[opposite])continue
 const hit=closestPin(obj,x,y)
 if(hit.d<=24&&(!choice||hit.d<choice.d))choice={...hit,obj}
 }
 const obj=choice?.obj||get(grab.original[key])
 m[key]=id(obj);m.pins=copy(pins);m.pins[+end]=closestPin(obj,x,y).pin
 if(grab.original.bends&&pins[+end][0]===m.pins[+end][0])m.bends=copy(grab.original.bends)
 else delete m.bends
 return
 }
 if(!pins)return
 const P=copy(path),A=P[k],B=P[k+1],i=A[0]===B[0]?0:1,j=1-i
 const value=i===0?x:y
 const dist=Math.abs(B[j]-A[j]),d=Math.sign(B[j]-A[j])*Math.min(24,dist/3)
 const u=A.slice(),v=B.slice(),mid=[]
 if(!k){u[j]+=d;mid.push(u.slice())}
 if(k===P.length-2)v[j]-=d
 u[i]=v[i]=value;mid.push(u,v)
 if(k===P.length-2){const q=v.slice();q[i]=B[i];mid.push(q)}
 const result=[...P.slice(0,k||1),...mid,...P.slice(Math.min(P.length-1,k+2))]
 m.pins=pins;m.bends=result.slice(1,-1)
 }
 // Round only the rendered path. Keep the orthogonal points for editing.
 function roundedPath(points){
 let d='M'+points[0]
 for(let i=1;i<points.length-1;i++){
 const [a,b]=points[i-1],[x,y]=points[i],[c,e]=points[i+1]
 const dx=x-a,dy=y-b,ux=c-x,uy=e-y
 const cross=dx*uy-dy*ux
 if(!cross||dx*ux+dy*uy!==0){d+=' L'+points[i];continue}
 const r=Math.min(12,Math.hypot(dx,dy)/2,Math.hypot(ux,uy)/2)
 d+=' L'+[x-Math.sign(dx)*r,y-Math.sign(dy)*r]
 d+=' A'+r+' '+r+' 0 0 '+(cross>0?1:0)+' '+[x+Math.sign(ux)*r,y+Math.sign(uy)*r]
 }
 return d+' L'+points.at(-1)
 }
 function paint(){
 svg.replaceChildren()
 back.disabled=!undo.length;forward.disabled=!redo.length
 del.disabled=!get(sel);dupe.disabled=del.disabled||!!get(sel)?.[4].from
 swatches.forEach((n,i)=>n.classList.toggle('chosen',colors[i]===ink))
 const selected=get(sel)
 syncProps(selected)
 corner.hidden=!selected||!isLine(selected)||mode!=='选择'
 corner.value=selected?.[4].rounded?'round':'square'
 resetLine.hidden=!selected||!isLine(selected)||!selected[4].from
 if(mode==='选择')hint.textContent=selected&&isLine(selected)?'拖动圆点调整端点或吸附到其他图形 · 拖动线段改变走向 · 双击添加信号名':'拖入形状 · 双击改文字 · 点击连线调整走向 · Delete 删除'
 let overlay
 for(const p of items){
 const [kind,color,pts,label]=p
 const g=elem(svg,'g',{'data-id':id(p)})
 const [x,y,w,h]=box(p)
 let cx=x+w/2,cy=y+h/2
 if(shape(p)){
 paintShape(g,kind==='元件'?label:kind,x,y,w,h,color,p[4])
 if(kind==='模块')cy+=h*.1
 if(kind==='三角形'||kind==='直角三角')cy+=h/6
 if(kind==='倒三角')cy-=h/6
 if(kind==='直角三角'||kind==='缓冲器')cx-=w/6
 }else{
 const points=route(p)
 const round=isLine(p)&&p[4].rounded
 const tag=round?'path':'polyline'
 const line={...(round?{d:roundedPath(points)}:{points:points.join(' ')}),fill:'none','stroke-linejoin':isLine(p)?'miter':'round','stroke-linecap':'round'}
 if(isLine(p)){
 if(mode!=='选择')g.setAttribute('pointer-events','none')
 elem(g,'path',{d:line.d||'M'+points.join(' L'),fill:'none','stroke-linejoin':'miter',stroke:'white','stroke-width':kind==='总线'?7:5,'pointer-events':'none'})
 }
 elem(g,tag,{...line,stroke:'transparent','stroke-width':17,'data-ui':1})
 elem(g,tag,{...line,stroke:color,'stroke-width':kind==='总线'?4:2})
 if(isLine(p)&&kind!=='折线'){
 const [u,v]=points.at(-1),[a,c]=points.at(-2)||points[0]
 elem(g,'path',{d:'M0 0L-12 -5L-12 5Z',transform:'translate('+u+' '+v+') rotate('+Math.atan2(v-c,u-a)*180/Math.PI+')',fill:color})
 const index=Math.floor((points.length-1)/2)
 cx=(points[index][0]+points[index+1][0])/2;cy=(points[index][1]+points[index+1][1])/2-12
 }
 }
 if(label){
 const lines=String(label).split(' / ')
 const size=shape(p)?limit(Math.min((w-8)/Math.max(1,...lines.map(t=>Array.from(t).reduce((s,ch)=>s+(ch.charCodeAt(0)>255?1:.6),0))),h/(lines.length*1.35),w/5.5),9,19):16
 const rgb=parseInt((p[4].fill||color).slice(1),16),opacity=p[4].opacity??.09
 const light=255*(1-opacity)+opacity*((rgb>>16)*.299+((rgb>>8)&255)*.587+(rgb&255)*.114)
 lines.forEach((t,i)=>elem(g,'text',{x:cx,y:cy+(i-(lines.length-1)/2)*size*1.2+size*.34,'font-size':size,'text-anchor':'middle',fill:kind==='标注'?color:canFill(p)&&light<140?'white':'#203757',stroke:isLine(p)?'white':'none','stroke-width':5,'paint-order':'stroke'},t))
 }
 if(sel===id(p)||start===id(p)){
 const ui=elem(g,'g',{'data-ui':1})
 overlay=ui;ui.setAttribute('data-wire',id(p))
 if(shape(p)){
 elem(ui,'rect',{x:x-4,y:y-4,width:w+8,height:h+8,fill:'none',stroke:'#1976df','stroke-dasharray':'4 3'})
 if(mode==='选择')for(const [i,j] of [[0,0],[0,1],[1,0],[1,1]])elem(ui,'rect',{x:x+w*i-5,y:y+h*j-5,width:10,height:10,stroke:'#1976df',fill:'white','data-grip':''+i+j,cursor:i===j?'nwse-resize':'nesw-resize'})
 }else{
 const path=route(p)
 const curved=isLine(p)&&p[4].rounded
 elem(ui,curved?'path':'polyline',{...(curved?{d:roundedPath(path)}:{points:path.join(' ')}),fill:'none',stroke:'#138bff','stroke-opacity':.24,'stroke-width':9})
 if(isLine(p)&&mode==='选择'){
 const r=limit(5/(svg.getBoundingClientRect().width/W||1),2,14)
 if(p[4].from)path.slice(1).forEach(([x,y],i)=>{
 const [u,v]=path[i]
 if(Math.hypot(u-x,v-y)<r*4)return
 elem(ui,'rect',{x:(u+x)/2-r,y:(v+y)/2-r,width:2*r,height:2*r,rx:1,fill:'#fff',stroke:'#1263c6','stroke-width':1.5,'data-segment':i,cursor:u===x?'ew-resize':'ns-resize'})
 })
 ;[path[0],path.at(-1)].forEach(([cx,cy],i)=>elem(ui,'circle',{cx,cy,r:r*1.15,fill:'#1263c6',stroke:'white','stroke-width':1.5,'data-end':i,cursor:'crosshair'}))
 }
 }
 }
 }
 if(overlay)svg.append(overlay)
 }
 svg.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||drag)return
 svg.focus({preventScroll:true})
 const p=get(e.target.closest('[data-id]')?.dataset.id??e.target.closest('[data-wire]')?.dataset.wire),[x,y]=pos(e)
 if(mode==='连线'||mode==='总线'){
 if(!p||!shape(p)){start=sel=null;paint();return}
 if(!start){start=sel=id(p);paint();hint.textContent='请点击目标图形，Esc 取消';return}
 if(start!==id(p))change(()=>{sel=uid();items.push([mode,ink,[[0,0],[0,0]],'',{id:sel,from:start,to:id(p)}])})
 start=null;setMode('选择');return
 }
 const before=copy(items)
 if(mode==='笔'){sel=uid();items.push(['笔',ink,[[x,y]],'',{id:sel}])}
 else{
 sel=p?id(p):null;if(p)ink=p[1]
 if(!p){paint();return}
 }
 svg.setPointerCapture(e.pointerId)
 drag={before,x,y,p:copy(get(sel)),grip:e.target.dataset.grip}
 if(mode==='选择'&&isLine(p)&&(p[4].from||e.target.dataset.end!==undefined)){
 drag.line=lineGrab(p,x,y,e.target.dataset);drag.line.original=copy(p[4])
 }
 paint()
 }
 svg.onpointermove=e=>{
 if(!drag||!e.isPrimary)return
 const [x,y]=pos(e),{p,grip}=drag,item=get(sel)
 if(!item)return
 if(drag.line){
 if(Math.hypot(x-drag.x,y-drag.y)<2)return
 adjust(item,drag.line,x,y)
 }else if(mode==='笔')item[2].push([x,y])
 else if(grip){
 const [i,j]=grip.split('').map(Number)
 const a=item[2][1-i][0],c=item[2][1-j][1]
 item[2][i][0]=i?Math.max(a+20,snap(x)):Math.min(a-20,snap(x))
 item[2][j][1]=j?Math.max(c+20,snap(y)):Math.min(c-20,snap(y))
 }else{item[2]=p[2];shift(item,snap(x-drag.x),snap(y-drag.y))}
 paint()
 }
 svg.onpointerup=svg.onpointercancel=e=>{
 if(!drag||!e.isPrimary)return
 const prev=drag.before;drag=null;commit(prev);syncProps(get(sel))
 }
 svg.onkeydown=e=>{
 if(e.key==='Escape'){sel=null;drag=null;setMode('选择')}
 if(drag)return
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove()}
 if(e.key==='Enter')rename(get(sel))
 if(e.ctrlKey||e.metaKey){
 const fn={d:duplicate,z:()=>travel(undo,redo),y:()=>travel(redo,undo)}[e.key.toLowerCase()]
 if(fn){e.preventDefault();fn()}
 }
 }
 let last
 svg.addEventListener('pointerdown',e=>{
 if(mode!=='选择')return
 const key=e.target.closest('[data-id]')?.dataset.id
 if(e.target.dataset.end!==undefined||e.target.dataset.segment!==undefined){last=null;return}
 if(key&&key===last?.key&&Date.now()-last.time<360&&!e.target.dataset.grip&&Math.hypot(last.x-e.clientX,last.y-e.clientY)<5){
 e.stopImmediatePropagation();last=null;rename(get(key));return
 }
 last={key,time:Date.now(),x:e.clientX,y:e.clientY}
 },true)
 setMode('选择')
}

const examples={
'握手总线':`{ signal: [
  { name: 'clk', wave: 'p.........' },
  ['AXI Stream',
    { name: 'TVALID', wave: '0.1....0..', node: '..a.......' },
    { name: 'TREADY', wave: '0...1...0.', node: '....b.....' },
    { name: 'TDATA',  wave: 'x.3..45x..', data: ['D0', 'D1', 'D2'] }
  ]
],
  edge: ['a~>b wait'],
  head: { tick: 0 }, config: { hscale: 2 }
}`,
'时钟与相位':`{ signal: [
  { name: 'clk', wave: 'P.......' },
  { name: 'div2', wave: 'p...', period: 2 },
  { name: 'shift', wave: 'p...', period: 2, phase: 0.5 },
  { name: 'negedge', wave: 'N.......' },
  { name: 'reset_n', wave: '0.1.....' }
], head: { text: 'Clock domains', tick: 0 } }`,
'分组与箭头':`{ signal: [
  { name: 'clk', wave: 'p........' },
  ['Master', { name: 'req', wave: '01....0..', node: '.a....c..' }],
  {},
  ['Slave', { name: 'ack', wave: '0..1...0.', node: '...b...d.' },
            { name: 'data', wave: 'z..3...z.', data: '0xFE' }]
], edge: ['a~>b latency', 'b-~>c', 'c~>d'], foot: { tock: 1 } }`,
'四态与总线':`{ signal: [
  { name: 'clk', wave: 'p...|......' },
  { name: 'bus', wave: 'x234|56789z', data: 'A B C D E F G H' },
  { name: 'io', wave: 'z01x|z.1.0.' },
  { name: 'en', wave: '01..|....0.' }
], config: { hscale: 2 } }`,
'空白':`{ signal: [
  { name: 'clk', wave: 'p.......' },
  { name: 'sig', wave: '0.......' }
] }`
}
function fifoCopy(b){
 const signal=[{name:'clk',wave:'p...........'}]
 ;['wr_en','rd_en','full','empty','count'].forEach((name,j)=>{
 const v=Array.from({length:12},(_,i)=>sample(b.wr,b.rd,b.depth,j,i))
 const row={name,wave:v.map((x,i)=>v[i-1]===x?'.':j===4?'=':String(x)).join('')}
 if(j===4)row.data=v.filter((x,i)=>x!==v[i-1]).map(String)
 signal.push(row)
 })
 addBlock({type:'wavedrom',value:JSON.stringify({signal,head:{tick:0}},null,2)})
}
function waveSource(v){
 if(v.length>64000)throw Error('源码长度超过 64,000 字符')
 const data=JSON5.parse(v)
 if(!Array.isArray(data?.signal))throw Error('需要 signal 数组')
 const safe=(val,depth=0)=>{
 if(depth>24)throw Error('分组嵌套过深')
 if(val&&typeof val==='object'){
 for(const k of Object.keys(val)){
 if(['__proto__','constructor','prototype'].includes(k))throw Error('无效字段')
 safe(val[k],depth+1)
 }
 }else if(typeof val==='number'&&(!Number.isFinite(val)||Math.abs(val)>1e7))throw Error('数值超出范围')
 }
 safe(data)
 const cfg=data.config||{}
 if(cfg.skin&&!Object.hasOwn(WaveSkin,cfg.skin))throw Error('未加载该皮肤')
 const h=cfg.hscale??1
 if(!Number.isInteger(h)||h<1||h>16)throw Error('hscale 取值为 1 至 16')
 if(cfg.hbounds&&(!Array.isArray(cfg.hbounds)||cfg.hbounds.length!==2||cfg.hbounds.some(x=>!Number.isFinite(x)||Math.abs(x)>2048)))throw Error('hbounds 超出范围')
 let count=0,size=0
 function signals(rows){
 for(const r of rows){
 if(Array.isArray(r)){signals(r.slice(typeof r[0]==='string'?1:0));continue}
 if(!r||typeof r!=='object')throw Error('请检查信号或分组')
 const period=r.period??1,phase=r.phase??0
 if(!Number.isFinite(period)||period<=0||period>128||!Number.isFinite(phase)||Math.abs(phase)>1024)throw Error('请检查 period 和 phase')
 if(r.wave!==undefined&&typeof r.wave!=='string')throw Error('wave 应为字符串')
 size+=(r.wave?.length||1)*h*Math.max(period,1)
 if(++count>128||size>24000)throw Error('图形过大，请拆分时序图')
 }
 }
 signals(data.signal)
 if(!count)throw Error('请添加信号')
 return data
}
function waveEditor(block,tools,b){
 const panel=document.createElement('div');panel.className='wdView'
 const host=document.createElement('div');panel.append(host)
 const root=host.attachShadow({mode:'open'})
 const msg=document.createElement('div');msg.className='wdMessage';msg.hidden=true
 const wrap=document.createElement('div');wrap.className='source wdSource';wrap.hidden=true
 block.append(panel,msg,wrap)
 const bar=document.createElement('div');bar.className='tools';wrap.append(bar)
 const cm=CodeMirror(wrap,{value:b.value,mode:'javascript',lineNumbers:true,matchBrackets:true,indentUnit:2,tabSize:2,lineWrapping:true,extraKeys:{'Ctrl-Enter':()=>draw()}})
 const edit=button(tools,'编辑',()=>{wrap.hidden=!wrap.hidden;edit.textContent=wrap.hidden?'编辑':'收起源码';if(!wrap.hidden){cm.refresh();cm.focus()}})
 const zoom=document.createElement('select');zoom.title='预览比例'
 for(const [n,v] of [['适应宽度',0],['75%',.75],['100%',1],['150%',1.5],['200%',2]])zoom.add(new Option(n,v))
 tools.append(zoom)
 function scale(){
 const svg=root.querySelector('svg')
 if(!svg)return
 host.style.width=+zoom.value?svg.viewBox.baseVal.width*zoom.value+'px':'100%'
 }
 zoom.onchange=scale
 button(tools,'SVG',()=>svgDownload(root))
 button(tools,'PNG',()=>pngDownload(root))
 button(tools,'源码',()=>download(new Blob([cm.getValue()],{type:'text/plain'}),'时序图.json5'),'下载 WaveJSON 源码')
 const template=document.createElement('select');template.add(new Option('示例模板',''))
 Object.keys(examples).forEach(x=>template.add(new Option(x,x)))
 template.onchange=()=>{
 if(template.value&&confirm('用示例替换当前时序源码？可用 Ctrl+Z 撤销。'))cm.replaceRange(examples[template.value],{line:0,ch:0},{line:cm.lastLine(),ch:cm.getLine(cm.lastLine()).length})
 template.value=''
 }
 bar.append(template)
 for(const [key,hint] of [['p','正沿时钟'],['n','负沿时钟'],['0','低'],['1','高'],['.','延续'],['x','未知'],['z','高阻'],['=','总线'],['|','间隔']]){
 button(bar,key,()=>{cm.replaceSelection(key);cm.focus()},hint)
 }
 button(bar,'撤销',()=>cm.undo())
 button(bar,'重做',()=>cm.redo())
 wrap.insertAdjacentHTML('beforeend','<div class="hint">WaveJSON · 点击上方符号插入光标处。支持注释、单引号、分组、node / edge、period / phase 和 config.skin。</div>')
 let timer
 function draw(){
 clearTimeout(timer)
 const stage=document.createElement('div'),prefix='wd'+(++serial)+'_'
 stage.id=prefix+'0';stage.hidden=true
 try{
 const source=waveSource(cm.getValue())
 document.body.append(stage)
 WaveDrom.RenderWaveForm(0,source,prefix,false,false)
 const svg=stage.firstElementChild
 if(!svg||svg.localName!=='svg'||!svg.viewBox.baseVal.width)throw Error('未生成有效波形，请检查信号定义')
 for(const el of svg.querySelectorAll('*')){
 if(!['style','defs','marker','g','rect','text','tspan','path','use','line','circle','polyline','polygon','title','desc','ellipse'].includes(el.localName)){el.remove();continue}
 for(const a of Array.from(el.attributes))if(/^on/i.test(a.name)||(a.localName==='href'&&!a.value.startsWith('#')))el.removeAttributeNode(a)
 }
 const style=document.createElement('style');style.textContent='svg{display:block;width:100%;height:auto}'
 root.replaceChildren(style,svg);scale()
 msg.hidden=true
 }catch(e){
 msg.hidden=false;msg.textContent=(root.querySelector('svg')?'显示上次有效波形 · ':'')+e.message
 }finally{stage.remove()}
 }
 cm.on('change',()=>{b.value=cm.getValue();save();clearTimeout(timer);timer=setTimeout(draw,220)})
 draw()
}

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
