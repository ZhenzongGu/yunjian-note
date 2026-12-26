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
