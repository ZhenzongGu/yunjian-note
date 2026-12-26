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
