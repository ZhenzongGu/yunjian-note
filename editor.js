'use strict'
const $=s=>document.querySelector(s)
const {sample,toggle}=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob('WASM_BASE64'),v=>v.charCodeAt(0)))).exports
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
