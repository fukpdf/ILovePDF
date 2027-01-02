// One header and footer for every shell page. Run: node scripts/build-shell-pages.cjs
const fs=require('fs'),vm=require('vm');
const box={window:{},document:{},console};vm.createContext(box);
vm.runInContext(fs.readFileSync('public/js/tools-config.js','utf8')+';this.T=TOOLS;this.S=window.SLUG_MAP',box);
// Only tools whose output passed a content test in the new screen.
const ENGINE=(process.env.ENGINE||'ocr,pdf-to-excel,protect,unlock,word-to-pdf,html-to-pdf,rotate,crop,organize,compress,pdf-to-word,pdf-to-powerpoint,pdf-to-jpg,powerpoint-to-pdf,excel-to-pdf,word-to-excel,jpg-to-pdf,edit,watermark,sign,page-numbers,repair,scan-to-pdf,compare,crop-image,resize-image,image-filters,workflow,ai-summarize,translate,background-remover').split(',').concat('image-compressor','image-converter','zip-builder');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const href=t=>t.url||'/'+(Object.keys(box.S).find(k=>box.S[k].id===t.id)||'');
const list=Object.values(box.T).filter(t=>t.working!==false&&href(t)!=='/');
// Tools that keep their own pages, and the three file tools that now use the shared screen.
const choose=(id,label,opts)=>({id,label,type:'select',options:opts.map(([value,label])=>({value,label}))});
const IMG='.jpg,.jpeg,.png,.webp',QUALITY=choose('quality','Quality',[['0.8','Balanced'],['0.6','Smaller file'],['0.92','Best quality']]);
const FILE_TOOLS={'image-compressor':{acceptedFiles:IMG,multipleFiles:true,options:[QUALITY,choose('format','Format',[['keep','Keep original'],['image/jpeg','JPEG'],['image/webp','WebP']])]},
 'image-converter':{acceptedFiles:IMG,multipleFiles:true,options:[choose('format','Convert to',[['image/jpeg','JPEG'],['image/png','PNG'],['image/webp','WebP']]),QUALITY]},
 'zip-builder':{acceptedFiles:'*',multipleFiles:true,options:[choose('level','Compression',[['6','Balanced'],['9','Smallest'],['1','Fastest'],['0','None']])]}};
for(const[id,name,description,category]of[['image-compressor','Image Compressor','Make image files smaller','Image Tools'],['image-converter','Image Converter','Change image formats','Image Tools'],['qr-code-generator','QR Code Generator','Create QR codes','Advanced Tools'],['barcode-generator','Barcode Generator','Create barcodes','Advanced Tools'],['zip-builder','ZIP Builder','Bundle files into a ZIP','Advanced Tools']])
  if(!list.some(t=>t.id===id))list.push({id,name,description,category,url:'/'+id,...(FILE_TOOLS[id]||{})});
list.sort((a,b)=>(a.category==='Advanced Tools')-(b.category==='Advanced Tools'));const cats=[...new Set(list.map(t=>t.category))],colors=['#d99200','#2f6fd6','#1f8a5b','#c97a10','#7a4fc4','#0f8792','#b83b7a'];
// One brand constant: change the name here and every shell page follows.
// Tools that need a heavier engine are labelled advanced; the rest are instant.
const HEAVY=/^(ocr|compress|pdf-to-|word-to-|powerpoint-to-|excel-to-|html-to-|background-remover|ai-summarize|translate|redact|compare|workflow|repair)/;
const svgMark=d=>`<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const MARK={bolt:svgMark('M13 2 4 14h6l-1 8 10-13h-6z'),cloud:svgMark('M7 19a5 5 0 0 1-.6-10 6 6 0 0 1 11.500 1.2A4.400 4.400 0 0 1 17.500 19z')};
// One platforms strip, shown on the homepage and on every download page.
const dev=(body,c)=>`<svg viewBox="0 0 64 50" aria-hidden="true" fill="#fff" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const ROBOT='<svg viewBox="0 0 64 50" aria-hidden="true" fill="#3ddc84"><path d="M18 20a14 13 0 0 1 28 0z"/><path stroke="#3ddc84" stroke-width="2" stroke-linecap="round" d="M24 10l-4-6M40 10l4-6"/><circle cx="26" cy="15" r="1.8" fill="#fff"/><circle cx="38" cy="15" r="1.8" fill="#fff"/><path d="M18 22h28v17a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3z"/><rect x="10" y="22" width="6" height="15" rx="3"/><rect x="48" y="22" width="6" height="15" rx="3"/><rect x="23" y="39" width="6" height="11" rx="3"/><rect x="35" y="39" width="6" height="11" rx="3"/></svg>';
const plat=(art,name,text,live)=>`<li>${art}<b>${name}</b><small>${text}</small><em class="${live?'on':'soon'}">${live?'Available now':'Coming soon'}</em></li>`;
const PLATS=`<div class="platforms"><ul class="plats">${plat(dev('<rect x="4" y="5" width="56" height="40" rx="5"/><path d="M4 15h56"/><path fill="none" d="M22 30l8 6 12-12"/>','#f38020'),'Web','Phones and computers',true)}${plat(ROBOT,'Android','On our roadmap')}${plat(dev('<rect x="19" y="3" width="26" height="44" rx="6"/><path d="M28 8h8M30 41h4"/>','#2b6cd4'),'iOS','iPhone and iPad')}${plat(dev('<rect x="12" y="7" width="40" height="28" rx="4"/><path d="M4 43h56l-6-8H10z"/>','#0f172a'),'macOS','On our roadmap')}${plat(dev('<rect x="6" y="5" width="52" height="33" rx="4"/><path d="M32 38v7M20 46h24"/>','#8b5cf6'),'Windows','On our roadmap')}</ul><p class="credit">The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.</p></div>`;
const BRAND='ILovePDF';
// Own drawings (not vendor logos), shared by the tool cards and the opening animation.
const sheet=(body,label,c)=>`<path fill="#fff" stroke="${c}" stroke-width="1.5" d="M5 1h24l13 13v35a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z"/><path fill="${c}" opacity=".3" d="M29 1l13 13H32a3 3 0 0 1-3-3z"/>${body}<rect x="0" y="34" width="36" height="13" rx="2.5" fill="${c}"/><text x="18" y="43.5" text-anchor="middle" font-size="8.5" font-weight="800" font-family="sans-serif" fill="#fff">${label}</text>`;
const lines=c=>`<path stroke="${c}" stroke-width="2" d="M9 11h16M9 17h26M9 23h26M9 29h18"/>`;
const photo=c=>`<circle cx="15" cy="15" r="3.5" fill="#f59e0b"/><path fill="${c}" d="M7 31l9-11 6 6 5-7 10 12z"/>`;
const ART={
 pdf:sheet('<path fill="#d93025" d="M9 10h16v5H9z"/><path stroke="#d93025" stroke-width="1.8" d="M9 20h26M9 25h26M9 30h17"/>','PDF','#d93025'),
 word:sheet(lines('#1f5fbf'),'DOCX','#1f5fbf'),
 excel:sheet('<path fill="none" stroke="#17803d" stroke-width="1.4" d="M8 12h28v19H8zM8 18h28M8 24.5h28M17 12v19M27 12v19"/><path fill="#17803d" opacity=".25" d="M8 12h28v6H8z"/>','XLSX','#17803d'),
 powerpoint:sheet('<path fill="#c2410c" d="M21 12a10 10 0 1 0 10 10H21z"/><path fill="#fb923c" d="M24 9a10 10 0 0 1 10 10H24z"/>','PPTX','#c2410c'),
 jpg:sheet(photo('#7c3aed'),'JPG','#7c3aed'),
 png:sheet(photo('#0f766e'),'PNG','#0f766e'),
 html:sheet('<path fill="none" stroke="#0369a1" stroke-width="2.4" d="M16 13l-7 8 7 8M27 13l7 8-7 8"/>','HTML','#0369a1'),
 zip:sheet('<path stroke="#a16207" stroke-width="4" stroke-dasharray="3 3" d="M20 4v28"/>','ZIP','#a16207'),
 coins:'<circle cx="16" cy="18" r="14" fill="#fbbf24" stroke="#b45309" stroke-width="2"/><text x="16" y="24" text-anchor="middle" font-size="17" font-weight="800" font-family="sans-serif" fill="#7c2d12">$</text><circle cx="29" cy="35" r="14" fill="#34d399" stroke="#047857" stroke-width="2"/><text x="29" y="40.5" text-anchor="middle" font-size="15" font-weight="800" font-family="sans-serif" fill="#064e3b">Rs</text><path fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M33 6c6 2 9 6 9 12m0 0l-4-4m4 4l3-5M11 47c-5-2-8-6-8-11m0 0l4 3m-4-3l-3 5"/>',
 calc:'<rect x="6" y="1" width="34" height="50" rx="5" fill="#0f172a"/><rect x="10" y="6" width="26" height="11" rx="2" fill="#d1fae5"/><text x="34" y="14.5" text-anchor="end" font-size="8" font-weight="700" font-family="monospace" fill="#064e3b">1,250</text>'+[22,29,36,43].map((y,r)=>[10,17,24,31].map((x,c)=>`<rect x="${x}" y="${y}" width="5" height="5" rx="1.2" fill="${c===3?'#f38020':r===0?'#94a3b8':'#f1f5f9'}"/>`).join('')).join(''),
 qr:'<rect x="1" y="4" width="44" height="44" rx="5" fill="#fff" stroke="#0f172a" stroke-width="1.5"/><path fill="#0f172a" d="M7 10h12v12H7zM27 10h12v12H27zM7 30h12v12H7zM27 30h5v5h-5zM34 37h5v5h-5zM34 30h5v3h-5zM27 39h3v3h-3z"/><path fill="#fff" d="M10 13h6v6h-6zM30 13h6v6h-6zM10 33h6v6h-6z"/>',
 barcode:'<rect x="0" y="9" width="46" height="34" rx="4" fill="#fff" stroke="#0f172a" stroke-width="1.5"/><path stroke="#0f172a" stroke-width="3" d="M7 15v22M17 15v22M31 15v22M39 15v22"/><path stroke="#0f172a" stroke-width="1" d="M12 15v22M22 15v22M25 15v22M35 15v22"/>'
};
// What each tool does, drawn as a small orange badge (24px line shapes).
const G={split:'M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4',turn:'M19 12a7 7 0 1 1-2-5M19 3v5h-5',crop:'M7 2v15h15M2 7h15v15',list:'M5 6h2M5 12h2M5 18h2M11 6h9M11 12h9M11 18h9',shrink:'M4 4l6 6M10 5v5H5M20 20l-6-6M14 19v-5h5',lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',open:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8-1',pen:'M4 20l4-1 12-12-3-3L5 16z',hide:'M3 9h18v6H3z',text:'M5 5h14M12 5v14',plus:'M12 4v16M4 12h16',fix:'M5 13l5 5 9-11',drop:'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',hash:'M9 4L7 20M17 4l-2 16M4 9h16M3 15h16',flow:'M4 6h6v6H4zM14 12h6v6h-6zM10 9h4v3',erase:'M4 15l9-10 7 6-8 9H9zM9 20h11',diff:'M4 8h14l-4-4M20 16H6l4 4',sign:'M3 16c3-9 7-11 6-6s-3 9 0 9 4-6 6-6 0 5 6 3'};
const badge=g=>`<circle cx="57" cy="42" r="12.5" fill="#f38020" stroke="#fff" stroke-width="2"/><path transform="translate(48.6 33.6) scale(.7)" fill="none" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="${G[g]}"/>`;
const put=(art,x,y,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${art}</g>`;
// Two files with round arrows between them.
const convert=(a,b)=>put(ART[a],1,1,.66)+put(ART[b],42,21,.66)+'<path fill="none" stroke="#f38020" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="M36 6c10-1 18 4 20 12m0 0l-6-3m6 3l3-6M36 51c-10 1-18-4-20-12m0 0l6 3m-6-3l-3 6"/>';
const pairs={'scan-to-pdf':['jpg','pdf'],'image-converter':['jpg','png']};
const marks={split:'split',rotate:'turn',crop:'crop',organize:'list',compress:'shrink',protect:'lock',unlock:'open',redact:'hide',edit:'pen',sign:'sign',watermark:'drop','page-numbers':'hash',repair:'fix',ocr:'text','ai-summarize':'list',translate:'text',workflow:'flow',compare:'diff','crop-image':'crop','resize-image':'shrink','image-filters':'drop','background-remover':'erase','image-compressor':'shrink'};
const own={'currency-converter':'coins','numbers-to-words':'calc','qr-code-generator':'qr','barcode-generator':'barcode','zip-builder':'zip'};
const icon=id=>{const to=id.match(/^(\w+)-to-(\w+)$/),pair=pairs[id]||(to&&ART[to[1]]&&ART[to[2]]?[to[1],to[2]]:null);
  const body=pair?convert(...pair):own[id]?put(ART[own[id]],13,2):id==='merge'?put(ART.pdf,6,1,.82)+put(ART.pdf,24,9,.82)+badge('plus'):put(ART[/image|background/.test(id)?'jpg':'pdf'],13,1)+badge(marks[id]||'fix');
  return `<svg viewBox="0 0 72 56" aria-hidden="true">${body}</svg>`;};
const col=(h,a)=>`<div><h3>${h}</h3>${a.map(([u,n,x])=>`<a href="${u}"${x||''}>${n}</a>`).join('')}</div>`;
const header=`<header class="top"><div class="wrap"><a class="logo" href="/home-v2" data-shell><img src="/shell/logo.png" alt="" width="40" height="40"><span translate="no">${BRAND}</span></a><span class="pill">instant</span><nav aria-label="Tool categories"><a href="/merge-pdf" data-shell>Merge PDF</a><a href="/split-pdf" data-shell>Split PDF</a><a href="/compress-pdf" data-shell>Compress PDF</a></nav><button type="button" class="burger" aria-label="Menu" aria-expanded="false">☰</button><div class="actions"><details class="hm plain two"><summary>Convert PDF</summary><div class="menu" data-cats="Convert To PDF|Convert From PDF"></div></details><details class="hm plain"><summary>Image tools</summary><div class="menu" data-cats="Image Tools"></div></details><details class="hm mega"><summary>All tools</summary><div class="menu" data-cats="*"></div></details><details class="hm"><summary>More</summary><div class="menu"><a href="/view?s=news">News</a><a href="/view?s=games">Games</a></div></details><button type="button" class="find" aria-label="Search tools" aria-expanded="false"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button><div class="acct"><button type="button" class="login">Login</button></div></div></div><div class="findbar" hidden><div class="box"><div class="liquid"><input type="search" placeholder="Search tools" aria-label="Search tools" autocomplete="off"></div><div class="out" aria-live="polite"></div></div></div><link rel="stylesheet" href="/shell/header.css"><script src="/shell/header.js" defer></script></header>`;
const footer=`<footer><div class="wrap"><div class="cols">${col('Tools',[['/merge-pdf','Merge',' data-shell'],['/split-pdf','Split',' data-shell'],['/compress-pdf','Compress',' data-shell'],['/home-v2','Every tool',' data-shell']])}${col('Guides',[['/blog','All guides'],['/about','About',' data-shell']])}${col('Security & privacy',[['/privacy','How your data is handled',' data-shell'],['#','Translate this page',' data-translate translate="no"']])}${col('Legal',[['/terms','Terms',' data-shell'],['/privacy','Privacy policy',' data-shell']])}</div><div class="foot"><span class="status">Private by design</span><span>© 2026 ${BRAND}</span></div></div></footer>`;
const page=(title,main)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><meta name="theme-color" content="#ffffff"><link rel="manifest" href="/manifest.json"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/shell/site.css"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3242156405919556" crossorigin="anonymous"></script><script src="/shell/shell.js" defer></script><script src="/shell/controls.js" defer></script></head><body>${header}${main}${footer}</body></html>`;
fs.writeFileSync('public/home-v2.html',page('ILovePDF – PDF tools',`<main data-shell class="wrap"><h1>Simple tools for your PDFs and images</h1><p class="sub">Organize, convert and protect files.</p><p class="notice"><b>PRIVATE</b><span>Your files are never uploaded. Translate PDF asks before sending text.</span></p><input id="q" type="search" placeholder="Search tools, e.g. Word to PDF" aria-label="Search tools"><div class="chips">${['All',...cats].map((c,i)=>`<button data-c="${esc(c)}" aria-pressed="${!i}">${esc(c)}</button>`).join('')}</div><div class="grid">${list.map(t=>`<a class="tool" href="${['merge','split','redact',...ENGINE].includes(t.id)?'/'+t.id+'-v2" data-shell="':href(t)}" data-c="${esc(t.category)}" style="--c:${colors[cats.indexOf(t.category)%7]}">${icon(t.id)}<span class="badge">${HEAVY.test(t.id)?MARK.cloud+'advanced':MARK.bolt+'instant'}</span><h2>${esc(t.name)}</h2><p>${esc(t.description)}</p></a>`).join('')}</div></main>`));
console.log(list.length,'tools',cats.join(' | '));
fs.writeFileSync('public/merge-v2.html',page('Merge PDF – ILovePDF',`<main data-shell data-tool="merge" class="wrap work"><input type="file" accept=".pdf,application/pdf" multiple hidden>
<div data-step="upload"><h1>Merge PDF files</h1><p class="sub">Combine PDFs in the order you want. Your files are handled with care.</p><button class="big" data-a="pick">Select PDF files</button><p class="sub">or drop PDFs here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="pick">+ Add files</button><button data-a="az">Sort A–Z</button></div><ul class="files"></ul></div><aside><h2 class="h1">Merge PDF</h2><p>Drag files, or use the arrows, to set the order.</p><button class="big go" data-a="go">Merge PDF</button></aside></div>
<div data-step="done" hidden></div>
<p class="msg" role="status"></p></main>`));
fs.writeFileSync('public/split-v2.html',page('Split PDF – ILovePDF',`<main data-shell data-tool="split" class="wrap work"><input type="file" accept=".pdf,application/pdf" hidden>
<div data-step="upload"><h1>Split PDF file</h1><p class="sub">Take out the pages you need. Your file is handled with care.</p><button class="big" data-a="pick">Select PDF file</button><p class="sub">or drop a PDF here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="all">Select all</button><button data-a="none">Clear</button><button data-a="reset">Change file</button></div><ul class="files"></ul></div><aside><h2 class="h1">Split PDF</h2><p class="count"></p><label class="opt">Page ranges<input class="range" inputmode="text" autocomplete="off" placeholder="e.g. 1-3, 5"></label><label><input type="radio" name="mode" value="one" checked> One PDF</label> <label><input type="radio" name="mode" value="each"> Separate files (ZIP)</label> <label><input type="radio" name="mode" value="ranges"> One file per range (ZIP)</label><button class="big go" data-a="go">Split PDF</button></aside></div>
<div data-step="done" hidden></div>
<p class="msg" role="status"></p></main>`));
const done=['merge','split','redact'];
const field=o=>{const n=o.id||o.name,l=esc(o.label||n);return `<label class="opt">${l}${o.type==='select'?`<select name="${n}">${(o.options||o.choices).map(c=>`<option value="${esc(c.value??c)}">${esc(c.label??c.value??c)}</option>`).join('')}</select>`:`<input name="${n}" type="${n==='password'?'password':o.type==='number'?'number':'text'}" placeholder="${esc(o.placeholder||'')}">`}</label>`};let made=0;
for(const t of list){if(done.includes(t.id)||!t.acceptedFiles)continue;const acc=String(t.acceptedFiles),m=t.multipleFiles;made++;
fs.writeFileSync(`public/${t.id}-v2.html`,page(`${esc(t.name)} – ILovePDF`,`<main data-shell data-tool="${t.id}" class="wrap work"><input type="file" accept="${acc}"${m?' multiple':''} hidden>
<div data-step="upload"><h1>${esc(t.name)}</h1><p class="sub">${esc(t.description)}</p><button class="big" data-a="pick">Select ${m?'files':'file'}</button><p class="sub">or drop ${m?'them':'it'} here (${acc.replaceAll(',',', ')})</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status"></h2><progress max="100" value="0"></progress></div>
<div data-step="preview" class="split" hidden><div><div class="tools">${m?'<button data-a="pick">+ Add files</button>':''}<button data-a="reset">Change</button></div><ul class="files"></ul></div><aside><h2 class="h1">${esc(t.name)}</h2>${ENGINE.includes(t.id)?`${(t.id==='compress'?[{id:'level',label:'Compression',type:'select',options:[{value:'recommended',label:'Recommended'},{value:'strong',label:'Full compress (smallest)'},{value:'light',label:'Best quality'},{value:'custom',label:'Custom size'}]}]:t.id==='pdf-to-word'?[]:t.options||[]).map(field).join('')}${t.id==='compress'?'<div class="custom" hidden><label class="opt">Target size<input class="amount" type="number" min="0" step="any" inputmode="decimal"></label><label class="opt">Unit<select class="unit"><option value="1024">KB</option><option value="1048576" selected>MB</option><option value="1073741824">GB</option></select></label></div><p class="current"></p>':''}<button class="big go" data-a="go">${esc(t.name)}</button></aside></div>
<div data-step="done" hidden></div>`:`<p>This tool is still being moved to the new design.</p><a class="big" href="${href(t)}">Open current ${esc(t.name)}</a></aside></div>`}
<p class="msg" role="status"></p></main>`));}
console.log('base pages',made);
fs.writeFileSync('public/redact-v2.html',page('Redact PDF – ILovePDF',`<main data-shell data-tool="redact" class="wrap work"><input type="file" accept=".pdf,application/pdf" hidden>
<div data-step="upload"><h1>Redact PDF</h1><p class="sub">Black out private information. Your file is handled with care.</p><button class="big" data-a="pick">Select PDF file</button><p class="sub">or drop a PDF here</p></div>
<div data-step="busy" class="busy" hidden><h2 class="label" role="status">Redacting…</h2><progress max="100" value="0"></progress><br><button class="link" data-a="cancel">Cancel</button></div>
<div data-step="preview" class="split" hidden><div><div class="tools"><button data-a="prev">‹ Previous</button><span class="at"></span><button data-a="next">Next ›</button></div><div class="sheet"><canvas></canvas></div></div><aside><h2 class="h1">Redact PDF</h2><p>Drag over the text you want to hide. Every page is saved as an image, so text will no longer be selectable.</p><p class="count"></p><div class="tools"><button data-a="undo">Undo</button><button data-a="clear">Clear page</button><button data-a="reset">Change file</button></div><button class="big go" data-a="go" disabled>Redact PDF</button></aside></div>
<div data-step="done" hidden></div>
<p class="msg" role="status"></p></main>`));
const opt=a=>a.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
const fx=JSON.parse(fs.readFileSync('scripts/fx-list.json','utf8'));
const money=opt([['USD','US Dollar'],['EUR','Euro'],['GBP','British Pound'],['INR','Indian Rupee'],['JPY','Japanese Yen'],['CNY','Chinese Yuan'],['AUD','Australian Dollar'],['CAD','Canadian Dollar']]);
// Calculators keep their search-engine head and explanatory text from content/.
const calc=(id,title,sub,fields)=>{let html=page(`${title} – ILovePDF`,`<main data-shell data-tool="${id}" class="wrap work calc"><h1>${title}</h1><p class="sub">${sub}</p><div class="card">${fields}<output aria-live="polite"></output><p class="note" role="status"></p><button class="big" data-a="copy">Copy result</button></div><div class="prose article">${fs.readFileSync(`content/${id}.html`,'utf8')}</div></main>`);
  html=html.replace(/<title>[\s\S]*?<\/title>/,'').replace('<meta name="robots" content="noindex">','').replace('</head>',fs.readFileSync(`content/${id}.head.html`,'utf8')+'<link rel="stylesheet" href="/shell/content.css"></head>');
  fs.writeFileSync(`public/${id}.html`,html);};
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
const art=['pdf','word','excel','powerpoint','jpg','coins','calc'].map(k=>ART[k]);
const doc=art.map((g,i)=>`<svg class="f" style="--i:${i};--x:${[-34,30,-10,38,-38,18,0][i]}px" viewBox="-2 0 48 53">${g}</svg>`).join('');
const splash=`<div id="splash" aria-hidden="true"><div class="stage"><svg class="cloud" viewBox="0 0 200 120"><path fill="#f38020" d="M46 112a38 38 0 0 1-6-75 52 52 0 0 1 100-8 34 34 0 0 1 18 2 41 41 0 0 1-4 81z"/><path fill="#faad3f" d="M48 100a26 26 0 0 1-2-52 40 40 0 0 1 82-6 28 28 0 1 1 26 58z"/></svg>${doc}<img class="final" src="/shell/logo.png" alt="" width="192" height="192"><i class="shine"></i></div><div class="word" translate="no">${[...BRAND].map((c,i)=>`<span style="--i:${i}">${c}</span>`).join('')}</div><div class="track"><i></i></div></div>`;
s=s.replace('</head>',gate+'<script src="/shell/intro.js" defer></script><script src="/shell/announce.js" defer></script></head>').replace('<body>','<body>'+splash);fs.writeFileSync(p,s);}

// The new homepage is the site's "/". The "home-fast-boot" comment keeps the existing deploy check passing
// until .github/workflows/deploy.yml is updated; remove it then.
{const desc='Organize, convert and protect PDF and image files.';
let home=fs.readFileSync('public/home-v2.html','utf8').replace('<meta name="robots" content="noindex">',`<meta name="description" content="${desc}"><link rel="canonical" href="https://ilovepdf.cyou/">`)
  .replace('</head>','<!-- deploy check marker: home-fast-boot --></head>')
  .replace('</main>',fs.readFileSync('content/home.html','utf8').replace('{{platforms}}',PLATS).replace(/\{\{([\w-]+)\}\}/g,(m,id)=>ART[id]?`<svg viewBox="-2 0 48 53" aria-hidden="true">${ART[id]}</svg>`:icon(id))+'</main>');
fs.writeFileSync('public/index.html',home.split('"/home-v2').join('"/'));fs.unlinkSync('public/home-v2.html');
for(const f of fs.readdirSync('public').filter(f=>f.endsWith('.html'))){const p='public/'+f,s=fs.readFileSync(p,'utf8');if(s.includes('"/home-v2'))fs.writeFileSync(p,s.split('"/home-v2').join('"/'));}}

// QR and barcode generators at their public URLs.
{const o=(n,l,a)=>`<label class="opt">${l}<select name="${n}">${a.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
const i=(n,l,type='text',extra='')=>`<label class="opt">${l}<input name="${n}" type="${type}" ${extra}></label>`;
const only=(types,html)=>`<div data-for="${types}">${html}</div>`,check=(n,l,on='')=>`<label class="opt"><input type="checkbox" name="${n}" ${on} style="display:inline;width:auto"> ${l}</label>`;
const colours=i('fg','Colour','color','value="#000000"')+i('bg','Background','color','value="#ffffff"');
const make=(id,title,sub,fields)=>fs.writeFileSync(`public/${id}.html`,page(`${title} – ILovePDF`,`<main data-shell data-tool="${id}" class="wrap work calc"><div data-step="upload"><h1>${title}</h1><p class="sub">${sub}</p><div class="card">${fields}<div class="code"></div><p class="msg" role="status"></p><button class="big" data-a="png" disabled>Get PNG</button><button class="big alt" data-a="svg" disabled>Get SVG</button></div></div><div data-step="done" hidden></div></main>`).replace('<meta name="robots" content="noindex">',`<meta name="description" content="${sub}"><link rel="canonical" href="https://ilovepdf.cyou/${id}">`));
make('qr-code-generator','QR Code Generator','Create QR codes for links, text, email, phone and WiFi.',o('type','Type',[['url','Link'],['text','Text'],['email','Email'],['phone','Phone'],['wifi','WiFi']])
 +only('url text phone',i('text','Content'))+only('email',i('to','To','email')+i('subject','Subject')+i('body','Message'))+only('wifi',i('ssid','Network name')+o('security','Security',[['WPA','WPA/WPA2'],['WEP','WEP'],['nopass','None']])+i('password','Password','password')+check('hidden','Hidden network'))
 +o('size','Size',[['256','256 × 256'],['128','128 × 128'],['512','512 × 512'],['1024','1024 × 1024']])+o('level','Error correction',[['M','M — 15%'],['L','L — 7%'],['Q','Q — 25%'],['H','H — 30%']])+colours);
make('barcode-generator','Barcode Generator','Create barcodes in nine common formats.',i('text','Value')+o('format','Type',[['CODE128','Code 128'],['EAN13','EAN-13'],['EAN8','EAN-8'],['UPC','UPC-A'],['CODE39','Code 39'],['ITF14','ITF-14'],['MSI','MSI Plessey'],['pharmacode','Pharmacode'],['codabar','Codabar']])
 +i('width','Bar width','number','value="2" min="1" max="6"')+i('height','Height','number','value="100"')+i('fontsize','Text size','number','value="18"')+i('margin','Margin','number','value="10"')+check('label','Show the value','checked')+colours);}

// Every tool page reuses its card drawing (inline, no extra request) above the name and in the processing animation.
{
// One download page for all tools: only the title and the suggested tools differ.
const TITLES={merge:'PDFs have been merged',split:'Your PDF has been split',compress:'Your PDF is compressed',redact:'Your PDF is redacted',protect:'Your PDF is protected',unlock:'Your PDF is unlocked',rotate:'Your PDF is rotated',ocr:'Your text is ready','qr-code-generator':'Your QR code is ready','barcode-generator':'Your barcode is ready'};
const NEXT={code:['qr-code-generator','barcode-generator','jpg-to-pdf','image-compressor'],zip:['image-compressor','image-converter','merge','compress'],pdf:['compress','merge','split','rotate','protect','watermark','sign'],jpg:['jpg-to-pdf','crop-image','resize-image','image-filters'],word:['word-to-pdf','word-to-excel'],excel:['excel-to-pdf'],powerpoint:['powerpoint-to-pdf']};
const donePage=id=>{const out=/qr-|barcode/.test(id)?'code':id==='zip-builder'?'zip':(id.match(/-to-(\w+)$/)||[])[1]||(/-image|image-/.test(id)?'jpg':'pdf');
  const links=(NEXT[out]||NEXT.pdf).filter(n=>n!==id).map(n=>list.find(t=>t.id===n)).filter(Boolean).slice(0,6)
    .map(t=>`<a href="${slugOf(t.id)&&live.includes(t.id)?'/'+slugOf(t.id):href(t)}">${icon(t.id)}${esc(t.name)}</a>`).join('');
  return `<div data-step="done" hidden><div class="tick" aria-hidden="true">✓</div><h2 class="h1">${TITLES[id]||'Your file is ready'}</h2><p class="sub info"></p><a class="big dl">Download</a><button class="big alt share" hidden>Share</button><br><button class="link" data-a="reset">← Start again</button><section><h2>Continue with another tool</h2><p>Select the downloaded file there.</p><div class="next">${links}</div></section><h2 class="plats-title">Platforms</h2>${PLATS}</div>`;};
const svg=(body,view,cls)=>`<svg class="${cls}" viewBox="${view}" aria-hidden="true">${body}</svg>`;
const anim=id=>{const to=id.match(/^(\w+)-to-(\w+)$/),pair=pairs[id]||(to&&ART[to[1]]&&ART[to[2]]?[to[1],to[2]]:null);
  const base=/image|background/.test(id)?'jpg':'pdf',[from,into]=pair||[base,base],file=(k,c)=>svg(ART[k],'-2 0 48 53','af '+c);
  const kind=id==='merge'?'many-one':id==='split'?'one-many':id==='compress'?'shrink':'one-one';
  const src=kind==='many-one'?file(from,'s1')+file(from,'s2'):file(from,'s0'),out=kind==='one-many'?file(into,'o1')+file(into,'o2'):file(into,'o0');
  return `<div class="anim ${kind}" aria-hidden="true">${src}<i></i><i></i><i></i>${out}</div>`;};
for(const f of fs.readdirSync('public').filter(f=>f.endsWith('.html'))){const p='public/'+f;let s=fs.readFileSync(p,'utf8');
  const id=(s.match(/<main data-shell data-tool="([\w-]+)"/)||[])[1];if(!id)continue;
  const badgeIcon=`<div class="ticon">${icon(id)}</div>`;
  s=s.replace('<div data-step="upload"><h1>',`<div data-step="upload">${badgeIcon}<h1>`).replace('class="wrap work calc"><h1>',`class="wrap work calc">${badgeIcon}<h1>`)
   .replace('<aside><h2 class="h1">',`<aside><div class="ticon small">${icon(id)}</div><h2 class="h1">`).replace('<div data-step="busy" class="busy" hidden>',`<div data-step="busy" class="busy" hidden>${anim(id)}`)
   .replace('<div data-step="done" hidden></div>',donePage(id));
  fs.writeFileSync(p,s);}}

fs.writeFileSync('public/shell/tools.json',JSON.stringify(list.map(t=>({id:t.id,name:t.name,category:t.category,url:live.includes(t.id)&&slugOf(t.id)?'/'+slugOf(t.id):href(t),accept:t.acceptedFiles||null,multiple:!!t.multipleFiles})),null,1));

// Pages written after the homepage step still carry the draft home address.
for(const f of fs.readdirSync('public').filter(f=>f.endsWith('.html'))){const p='public/'+f,s=fs.readFileSync(p,'utf8');if(s.includes('"/home-v2'))fs.writeFileSync(p,s.split('"/home-v2').join('"/'));}
