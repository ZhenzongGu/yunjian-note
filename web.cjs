const fs=require('fs'),path=require('path'),cp=require('child_process')
process.chdir(__dirname)
fs.mkdirSync('www',{recursive:true})
const dist=process.env.YJ_DEPS||path.join(require('os').tmpdir(),'yjcompiler')
const read=p=>fs.readFileSync(p,'utf8')
const dep=p=>read(path.join(dist,'node_modules',p))
const put=(p,s)=>fs.writeFileSync('www/'+p,s)
const pack=(file,entry)=>cp.execFileSync('tar',['-xOf',path.join(dist,file+'.tgz'),'package/'+entry],{maxBuffer:30000000})
const cm='codemirror/'
const list=['lib/codemirror.js','mode/verilog/verilog.js','mode/vhdl/vhdl.js','mode/clike/clike.js','mode/tcl/tcl.js','mode/python/python.js','mode/shell/shell.js','addon/fold/foldcode.js','addon/fold/foldgutter.js','addon/fold/brace-fold.js','addon/fold/indent-fold.js']
const wd='wavedrom-3.11.1',mm='mermaid-11.17.2'
list.push('mode/javascript/javascript.js')
put('vendor.js',[...list.map(p=>dep(cm+p)),dep('marked/lib/marked.umd.js'),dep('dompurify/dist/purify.min.js'),dep('json5/dist/index.min.js'),...['default','narrow','narrower','narrowerer','lowkey','dark'].map(s=>pack(wd,'skins/'+s+'.js')),pack(wd,'wavedrom.min.js')].join('\n;\n'))
put('mermaid.js',pack(mm,'dist/mermaid.min.js'))
put('katex.js',dep('katex/dist/katex.min.js'))
put('all.css',[...['lib/codemirror.css','theme/ayu-dark.css','addon/fold/foldgutter.css'].map(p=>dep(cm+p)),dep('katex/dist/katex.min.css').replaceAll('fonts/',''),read('style.css'),read('nas.css')].join('\n'))
const fonts=path.join(dist,'node_modules/katex/dist/fonts')
for(const f of fs.readdirSync(fonts))if(f.endsWith('.woff2'))put(f,fs.readFileSync(path.join(fonts,f)))
put('index.html',read('nas.html'))
const wasm=Buffer.from(require('@ictrobot/c2wasm').compileSnippet(read('wave.c').split('#ifdef')[0]).toBytes())
put('editor.js',[read('editor.js').replace('WASM_BASE64',wasm.toString('base64')),read('drawing.js'),read('timing.js'),read('blocks.js'),read('sync.js'),read('books.js')].join('\n'))
put('LICENSES.txt',[...['codemirror/LICENSE','marked/LICENSE.md','dompurify/LICENSE','katex/LICENSE','json5/LICENSE.md'].map(dep),pack(wd,'LICENSE'),pack(mm,'LICENSE')].join('\n'))

