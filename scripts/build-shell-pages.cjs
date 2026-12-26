// One header and footer for every shell page. Run: node scripts/build-shell-pages.cjs
const fs=require('fs'),vm=require('vm');
const box={window:{},document:{},console};vm.createContext(box);
vm.runInContext(fs.readFileSync('public/js/tools-config.js','utf8')+';this.T=TOOLS;this.S=window.SLUG_MAP',box);
// Only tools whose output passed a content test in the new screen.
const ENGINE=(process.env.ENGINE||'ocr,pdf-to-excel,protect,unlock,word-to-pdf,html-to-pdf,rotate,crop,organize,compress,pdf-to-word,pdf-to-powerpoint,pdf-to-jpg,powerpoint-to-pdf,excel-to-pdf,word-to-excel,jpg-to-pdf,edit,watermark,sign,page-numbers,repair,scan-to-pdf,compare,crop-image,resize-image,image-filters,workflow').split(',');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const href=t=>t.url||'/'+(Object.keys(box.S).find(k=>box.S[k].id===t.id)||'');
const list=Object.values(box.T).filter(t=>t.working!==false&&href(t)!=='/');
list.sort((a,b)=>(a.category==='Advanced Tools')-(b.category==='Advanced Tools'));const cats=[...new Set(list.map(t=>t.category))],colors=['#d99200','#2f6fd6','#1f8a5b','#c97a10','#7a4fc4','#0f8792','#b83b7a'];
const header='<header class="top"><div class="wrap"><a class="logo" href="/home-v2" data-shell>I<b>Love</b>PDF</a><nav><a href="/merge-v2" data-shell>Merge PDF</a><a href="/compress-pdf">Compress PDF</a><a href="/home-v2" data-shell>All tools</a></nav></div></header>';
const footer='<footer><div class="wrap"><span>© ILovePDF</span><a href="/privacy-v2" data-shell>Privacy</a><a href="/terms-v2" data-shell>Terms</a><a href="/about-v2" data-shell>About</a><a href="/blog">Blog</a><a href="#" data-translate translate="no">Translate</a></div></footer>';
const page=(title,main)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><meta name="theme-color" content="#fff3c4"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/shell/site.css"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3242156405919556" crossorigin="anonymous"></script><script src="/shell/shell.js" defer></script></head><body>${header}${main}${footer}</body></html>`;
fs.writeFileSync('public/home-v2.html',page('ILovePDF – PDF tools',`<main data-shell class="wrap"><h1>Every PDF tool you need, in one place</h1><p class="sub">Merge, split, compress and convert your files. Pick a tool to start.</p><input id="q" type="search" placeholder="Search tools, e.g. Word to PDF" aria-label="Search tools"><div class="chips">${['All',...cats].map((c,i)=>`<button data-c="${esc(c)}" aria-pressed="${!i}">${esc(c)}</button>`).join('')}</div><div class="grid">${list.map(t=>`<a class="tool" href="${['merge','split','redact','numbers-to-words','currency-converter',...ENGINE].includes(t.id)?'/'+t.id+'-v2" data-shell="':href(t)}" data-c="${esc(t.category)}" style="--c:${colors[cats.indexOf(t.category)%7]}"><i></i><h2>${esc(t.name)}</h2><p>${esc(t.description)}</p></a>`).join('')}</div></main>`));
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
const done=['merge','split','redact'];
const field=o=>{const n=o.id||o.name,l=esc(o.label||n);return `<label class="opt">${l}${o.type==='select'?`<select name="${n}">${(o.options||o.choices).map(c=>`<option value="${esc(c.value??c)}">${esc(c.label??c.value??c)}</option>`).join('')}</select>`:`<input name="${n}" type="${n==='password'?'password':o.type==='number'?'number':'text'}" placeholder="${esc(o.placeholder||'')}">`}</label>`};let made=0;
for(const t of list){if(done.includes(t.id)||!t.acceptedFiles)continue;const acc=String(t.acceptedFiles),m=t.multipleFiles;made++;
fs.writeFileSync(`public/${t.id}-v2.html`,page(`${esc(t.name)} – ILovePDF`,`<main data-shell data-tool="${t.id}" class="wrap work"><input type="file" accept="${acc}"${m?' multiple':''} hidden>
<div data-step="upload"><h1>${esc(t.name)}</h1><p class="sub">${esc(t.description)}</p><button class="big" data-a="pick">Select ${m?'files':'file'}</button><p class="sub">or drop ${m?'them':'it'} here (${acc.replaceAll(',',', ')})</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools">${m?'<button data-a="pick">+ Add files</button>':''}<button data-a="reset">Change</button></div><ul class="files"></ul></div><aside><h1>${esc(t.name)}</h1>${ENGINE.includes(t.id)?`${(t.options||[]).map(field).join('')}<button class="big go" data-a="go">${esc(t.name)}</button></aside></div>
<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h1>Your file is ready</h1><p class="sub info"></p><a class="big dl">Download</a><br><button class="link" data-a="reset">← Start again</button></div>`:`<p>This tool is still being moved to the new design.</p><a class="big" href="${href(t)}">Open current ${esc(t.name)}</a></aside></div>`}
<p class="msg" role="status"></p></main>`));}
console.log('base pages',made);
fs.writeFileSync('public/redact-v2.html',page('Redact PDF – ILovePDF',`<main data-shell data-tool="redact" class="wrap work"><input type="file" accept=".pdf,application/pdf" hidden>
<div data-step="upload"><h1>Redact PDF</h1><p class="sub">Black out private information. Your file stays on your device.</p><button class="big" data-a="pick">Select PDF file</button><p class="sub">or drop a PDF here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status">Redacting…</h2><progress max="100" value="0"></progress><br><button class="link" data-a="cancel">Cancel</button></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="prev">‹ Previous</button><span class="at"></span><button data-a="next">Next ›</button></div><div class="sheet"><canvas></canvas></div></div><aside><h1>Redact PDF</h1><p>Drag over the text you want to hide. Every page is saved as an image, so text will no longer be selectable.</p><p class="count"></p><div class="tools"><button data-a="undo">Undo</button><button data-a="clear">Clear page</button><button data-a="reset">Change file</button></div><button class="big go" data-a="go" disabled>Redact PDF</button></aside></div>
<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h1>Your PDF is redacted</h1><p class="sub">Open the file and check every page before you share it.</p><a class="big dl">Download</a><br><button class="link" data-a="reset">← Redact another file</button></div>
<p class="msg" role="status"></p></main>`));
const opt=a=>a.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
const fx=vm.runInNewContext(fs.readFileSync('public/currency-converter.html','utf8').match(/FX_LIST\s*=\s*(\[[\s\S]*?\]);/)[1]);
const money=opt([['USD','US Dollar'],['EUR','Euro'],['GBP','British Pound'],['INR','Indian Rupee'],['JPY','Japanese Yen'],['CNY','Chinese Yuan'],['AUD','Australian Dollar'],['CAD','Canadian Dollar']]);
const calc=(id,title,sub,fields)=>fs.writeFileSync(`public/${id}-v2.html`,page(`${title} – ILovePDF`,`<main data-shell data-tool="${id}" class="wrap work calc"><h1>${title}</h1><p class="sub">${sub}</p><div class="card">${fields}<output aria-live="polite"></output><p class="note" role="status"></p><button class="big" data-a="copy">Copy result</button></div></main>`));
calc('numbers-to-words','Numbers to Words','Type a number and read it in words, currency or cheque style.',`<label class="opt">Number<input name="number" inputmode="decimal" autocomplete="off"></label><label class="opt">Style<select name="mode">${opt([['words','Words'],['currency','Currency'],['check','Cheque']])}</select></label><label class="opt cur">Currency<select name="currency">${money}</select></label><label class="opt">Letter case<select name="case">${opt([['lowercase','lowercase'],['UPPERCASE','UPPERCASE'],['Title Case','Title Case'],['Sentence Case','Sentence case']])}</select></label>`);
const list2=fx.map(([c,n])=>[c,`${c} — ${n}`]),sel=(n,d)=>`<label class="opt">${n==='from'?'From':'To'}<select name="${n}">${opt(list2).replace(`value="${d}"`,`value="${d}" selected`)}</select></label>`;
calc('currency-converter','Currency Converter','Convert between currencies with published daily rates.',`<label class="opt">Amount<input name="amount" type="number" min="0" step="any" value="1"></label>${sel('from','USD')}<button class="link" data-a="swap">⇅ Swap</button>${sel('to','PKR')}`);

// Publish finished tools at their public URLs (merge-v2.html -> merge-pdf.html).
// Pages that already exist with their own content (numbers-to-words, currency-converter) are left alone for now.
const slugOf=id=>Object.keys(box.S).find(k=>box.S[k].id===id);
const live=['merge','split','redact',...ENGINE].filter(id=>{const k=slugOf(id);return k&&fs.existsSync(`public/${id}-v2.html`)&&!['numbers-to-words','currency-converter'].includes(k);});
const relink=s=>live.reduce((t,id)=>t.split(`"/${id}-v2"`).join(`"/${slugOf(id)}"`),s);
const shellPages=fs.readdirSync('public').filter(f=>f.endsWith('-v2.html'));
for(const f of shellPages){const id=f.slice(0,-8),p='public/'+f;let s=relink(fs.readFileSync(p,'utf8'));
  if(!live.includes(id)){fs.writeFileSync(p,s);continue;}
  const t=list.find(t=>t.id===id),url='https://ilovepdf.cyou/'+slugOf(id);
  s=s.replace('<meta name="robots" content="noindex">',`<meta name="description" content="${esc(t.description)} Free, and your files stay on your device."><link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(t.name)} – ILovePDF"><meta property="og:description" content="${esc(t.description)}"><meta property="og:url" content="${url}"><script type="application/ld+json">${JSON.stringify({"@context":"https://schema.org","@type":"SoftwareApplication",name:t.name,url,description:t.description,applicationCategory:"UtilitiesApplication",operatingSystem:"Any",offers:{"@type":"Offer",price:"0",priceCurrency:"USD"}}).replace(/</g,"\\u003c")}</script>`);
  fs.writeFileSync(`public/${slugOf(id)}.html`,s);fs.unlinkSync(p);}
console.log('live tool URLs',live.length);

// Opening animation, homepage only: logo, name letter by letter, loading bar, then the site rises in.
{const p='public/home-v2.html';let s=fs.readFileSync(p,'utf8');
const gate=`<script>try{if(!sessionStorage.getItem('intro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('intro')}catch(e){}</script>`;
const splash=`<div id="splash" aria-hidden="true"><img src="/favicon.svg" alt="" width="72" height="72"><div class="word" translate="no">${[...'ILovePDF'].map((c,i)=>`<span style="--i:${i}"${i>0&&i<5?' class="love"':''}>${c}</span>`).join('')}</div><div class="track"><i></i></div></div>`;
s=s.replace('</head>',gate+'<script src="/shell/intro.js" defer></script></head>').replace('<body>','<body>'+splash);fs.writeFileSync(p,s);}
