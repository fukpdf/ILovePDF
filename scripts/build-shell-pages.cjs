// One header and footer for every shell page. Run: node scripts/build-shell-pages.cjs
const fs=require('fs'),vm=require('vm');
const box={window:{},document:{},console};vm.createContext(box);
vm.runInContext(fs.readFileSync('public/js/tools-config.js','utf8')+';this.T=TOOLS;this.S=window.SLUG_MAP',box);
// Only tools whose output passed a content test in the new screen.
const ENGINE=(process.env.ENGINE||'ocr,pdf-to-excel,protect,unlock,word-to-pdf,html-to-pdf,rotate,crop,organize,compress,pdf-to-word,pdf-to-powerpoint,pdf-to-jpg,powerpoint-to-pdf,excel-to-pdf,word-to-excel,jpg-to-pdf,edit,watermark,sign,page-numbers,repair,scan-to-pdf,compare,crop-image,resize-image,image-filters,workflow').split(',');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const href=t=>t.url||'/'+(Object.keys(box.S).find(k=>box.S[k].id===t.id)||'');
const list=Object.values(box.T).filter(t=>t.working!==false&&href(t)!=='/');
list.sort((a,b)=>(a.category==='Advanced Tools')-(b.category==='Advanced Tools'));const cats=[...new Set(list.map(t=>t.category))],colors=['#e0342f','#2f6fd6','#1f8a5b','#c97a10','#7a4fc4','#0f8792','#b83b7a'];
const header='<header class="top"><div class="wrap"><a class="logo" href="/home-v2" data-shell>I<b>Love</b>PDF</a><nav><a href="/merge-v2" data-shell>Merge PDF</a><a href="/compress-pdf">Compress PDF</a><a href="/home-v2" data-shell>All tools</a></nav></div></header>';
const footer='<footer><div class="wrap"><span>© ILovePDF</span><a href="/privacy-v2" data-shell>Privacy</a><a href="/terms-v2" data-shell>Terms</a><a href="/about-v2" data-shell>About</a><a href="/blog">Blog</a></div></footer>';
const page=(title,main)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/shell/site.css"><script src="/shell/shell.js" defer></script></head><body>${header}${main}${footer}</body></html>`;
fs.writeFileSync('public/home-v2.html',page('ILovePDF – PDF tools',`<main data-shell class="wrap"><h1>Every PDF tool you need, in one place</h1><p class="sub">Merge, split, compress and convert your files. Pick a tool to start.</p><input id="q" type="search" placeholder="Search tools, e.g. Word to PDF" aria-label="Search tools"><div class="chips">${['All',...cats].map((c,i)=>`<button data-c="${esc(c)}" aria-pressed="${!i}">${esc(c)}</button>`).join('')}</div><div class="grid">${list.map(t=>`<a class="tool" href="${['merge','split',...ENGINE].includes(t.id)?'/'+t.id+'-v2" data-shell="':href(t)}" data-c="${esc(t.category)}" style="--c:${colors[cats.indexOf(t.category)%7]}"><i></i><h2>${esc(t.name)}</h2><p>${esc(t.description)}</p></a>`).join('')}</div></main>`));
for(const [name,title] of [['privacy','Privacy'],['terms','Terms'],['about','About']]){
const src=fs.readFileSync(`public/${name}.html`,'utf8'),i=src.indexOf('<h1'),j=src.search(/<footer/);
if(i>0&&j>i)fs.writeFileSync(`public/${name}-v2.html`,page(`${title} – ILovePDF`,`<main data-shell class="wrap prose">${src.slice(i,j).replace(/<script[\s\S]*?<\/script>/g,'')}</main>`));else console.log('skipped',name);}
console.log(list.length,'tools',cats.join(' | '));
const next=[['compress','Compress PDF'],['split','Split PDF'],['page-numbers','Add page numbers'],['watermark','Watermark'],['rotate','Rotate PDF'],['pdf-to-jpg','PDF to JPG']].map(([id,n])=>`<a href="${href(box.T[id]||list.find(t=>t.id===id))}">${n}</a>`).join('');
fs.writeFileSync('public/merge-v2.html',page('Merge PDF – ILovePDF',`<main data-shell data-tool="merge" class="wrap work"><input type="file" accept=".pdf,application/pdf" multiple hidden>
<div data-step="upload"><h1>Merge PDF files</h1><p class="sub">Combine PDFs in the order you want. Your files stay on your device.</p><button class="big" data-a="pick">Select PDF files</button><p class="sub">or drop PDFs here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="pick">+ Add files</button><button data-a="az">Sort A–Z</button></div><ul class="files"></ul></div><aside><h1>Merge PDF</h1><p>Drag files, or use the arrows, to set the order.</p><button class="big go" data-a="go">Merge PDF</button></aside></div>
<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h1>PDFs have been merged</h1><p class="sub info"></p><a class="big dl">Download merged PDF</a><br><button class="link" data-a="reset">← Merge more files</button><section><h2>Continue with another tool</h2><p>Select the downloaded file there.</p><div class="next">${next}</div></section></div>
<p class="msg" role="status"></p></main>`));
const nx=(ids)=>ids.map(id=>{const t=list.find(t=>t.id===id);return t?`<a href="${href(t)}">${esc(t.name)}</a>`:''}).join('');
fs.writeFileSync('public/split-v2.html',page('Split PDF – ILovePDF',`<main data-shell data-tool="split" class="wrap work"><input type="file" accept=".pdf,application/pdf" hidden>
<div data-step="upload"><h1>Split PDF file</h1><p class="sub">Take out the pages you need. Your file stays on your device.</p><button class="big" data-a="pick">Select PDF file</button><p class="sub">or drop a PDF here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="all">Select all</button><button data-a="none">Clear</button><button data-a="reset">Change file</button></div><ul class="files"></ul></div><aside><h1>Split PDF</h1><p class="count"></p><label><input type="radio" name="mode" value="one" checked> One PDF</label> <label><input type="radio" name="mode" value="each"> Separate files (ZIP)</label><button class="big go" data-a="go">Split PDF</button></aside></div>
<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h1>Your PDF has been split</h1><p class="sub info"></p><a class="big dl">Download</a><br><button class="link" data-a="reset">← Split another file</button><section><h2>Continue with another tool</h2><p>Select the downloaded file there.</p><div class="next">${nx(['merge','compress','rotate','page-numbers','watermark','pdf-to-jpg'])}</div></section></div>
<p class="msg" role="status"></p></main>`));
const done=['merge','split'];
const field=o=>{const n=o.id||o.name,l=esc(o.label||n);return `<label class="opt">${l}${o.type==='select'?`<select name="${n}">${(o.options||o.choices).map(c=>`<option value="${esc(c.value??c)}">${esc(c.label??c.value??c)}</option>`).join('')}</select>`:`<input name="${n}" type="${n==='password'?'password':o.type==='number'?'number':'text'}" placeholder="${esc(o.placeholder||'')}">`}</label>`};let made=0;
for(const t of list){if(done.includes(t.id)||!t.acceptedFiles)continue;const acc=String(t.acceptedFiles),m=t.multipleFiles;made++;
fs.writeFileSync(`public/${t.id}-v2.html`,page(`${esc(t.name)} – ILovePDF`,`<main data-shell data-tool="${t.id}" class="wrap work"><input type="file" accept="${acc}"${m?' multiple':''} hidden>
<div data-step="upload"><h1>${esc(t.name)}</h1><p class="sub">${esc(t.description)}</p><button class="big" data-a="pick">Select ${m?'files':'file'}</button><p class="sub">or drop ${m?'them':'it'} here (${acc.replaceAll(',',', ')})</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools">${m?'<button data-a="pick">+ Add files</button>':''}<button data-a="reset">Change</button></div><ul class="files"></ul></div><aside><h1>${esc(t.name)}</h1>${ENGINE.includes(t.id)?`${(t.options||[]).map(field).join('')}<button class="big go" data-a="go">${esc(t.name)}</button></aside></div>
<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h1>Your file is ready</h1><p class="sub info"></p><a class="big dl">Download</a><br><button class="link" data-a="reset">← Start again</button></div>`:`<p>This tool is still being moved to the new design.</p><a class="big" href="${href(t)}">Open current ${esc(t.name)}</a></aside></div>`}
<p class="msg" role="status"></p></main>`));}
console.log('base pages',made);
