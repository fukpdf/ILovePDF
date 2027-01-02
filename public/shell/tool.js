import {showResult,clearResult,releaseResult,restoreResult} from './result.js';
import {problem} from './validate.js';
import {progress} from './progress.js';
// One upload -> preview -> download screen. A tool differs only by its entry here.
const TOOLS={merge:{min:2,go:'Merge PDF',out:'merged.pdf',busy:'Merging'},split:{min:1,pages:true,out:'pages.pdf',busy:'Splitting'},organize:{min:1,pages:true,grid:true,worker:'split',out:'organized.pdf',busy:'Organizing'},rotate:{min:1,pages:true,grid:true,worker:'split',out:'rotated.pdf',busy:'Rotating'}};
const CDN='/vendor/';
export function mount(main){
  const cfg=TOOLS[main.dataset.tool]||{min:main.dataset.tool==='compare'?2:1,base:true},input=main.querySelector('input[type=file]'),exts=input.accept.split(',').filter(x=>x[0]==='.'),ok_=f=>!exts.length||exts.some(x=>f.name.toLowerCase().endsWith(x)),$=s=>main.querySelector(s);let files=[],worker,pdfjs;
  const msg=t=>$('.msg').textContent=t;
  // Translation is the one tool that sends text out, so it needs an explicit yes.
  if(main.dataset.tool==='translate')$('aside .go').insertAdjacentHTML('beforebegin','<label class="opt"><input type="checkbox" class="consent"> I agree that the text of this PDF is sent to the MyMemory translation service.</label>');
  if(main.dataset.tool==='sign')$('aside .go').insertAdjacentHTML('beforebegin','<input type="hidden" name="x"><input type="hidden" name="y">');
  const hint={crop:'Drag on a page to choose the area to keep.',edit:'Click a page to place your text.',sign:'Click a page to place your signature.'}[main.dataset.tool];
  if(hint)$('aside .go').insertAdjacentHTML('beforebegin',`<p class="count">${hint}</p>`);
  if(main.dataset.tool==='scan-to-pdf')$('[data-step=preview] .tools').insertAdjacentHTML('beforeend','<button data-a="az">Sort A–Z</button>');
  async function turned(f){if(!f.rot)return f.file;const b=await createImageBitmap(f.file),side=f.rot%180,c=document.createElement('canvas');c.width=side?b.height:b.width;c.height=side?b.width:b.height;const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(f.rot*Math.PI/180);x.drawImage(b,-b.width/2,-b.height/2);
    const type=/png$/i.test(f.file.name)?'image/png':'image/jpeg',out=await new Promise(r=>c.toBlob(r,type,.95));c.width=c.height=0;return new File([out],f.file.name,{type})}
  if(main.dataset.tool==='jpg-to-pdf'){const opt=(n,label,list)=>`<label class="opt">${label}<select name="${n}">${list.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
    $('aside .go').insertAdjacentHTML('beforebegin',opt('orientation','Page orientation',[['','Fit to image'],['portrait','A4 portrait'],['landscape','A4 landscape']])+opt('margin','Margin',[['','None'],['small','Small'],['big','Big']]));
    $('[data-step=preview] .tools').insertAdjacentHTML('beforeend','<button data-a="az">Sort A–Z</button>')}
  if(cfg.grid){main.querySelectorAll('aside label').forEach(e=>e.remove());const add=(a,t)=>{const b=document.createElement('button');b.className='link';b.dataset.a=a;b.textContent=t;$('aside .go').before(b)};add('rotall','Rotate all ⟳');if(main.dataset.tool==='organize')add('reverse','Reverse order')}
  const engine=()=>worker||(worker=new Worker(`/shell/${cfg.worker||main.dataset.tool}-worker.js`));
  const lib=()=>pdfjs||(pdfjs=import(CDN+'pdfjs-dist@4.10.38/build/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=CDN+'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return m}));
  const step=n=>main.querySelectorAll('[data-step]').forEach(e=>e.hidden=e.dataset.step!==n);
  const thumb=item=>queue=queue.then(()=>preview(item));
  async function preview(item){if(!files.includes(item))return;if(item.file.size>BIG){item.info=Math.round(item.file.size/MB)+' MB';return draw()}const n=item.file.name;if(!/\.pdf$/i.test(n)){if(/\.(jpe?g|png|webp)$/i.test(n))item.img=URL.createObjectURL(item.file);item.info=Math.max(1,Math.round(item.file.size/1024))+' KB';if(!input.multiple)item.html=await docHtml(item.file).catch(()=>'');return draw()}try{const m=await lib(),task=m.getDocument({data:await item.file.arrayBuffer(),isEvalSupported:false}),doc=await task.promise,page=await doc.getPage(1),v=page.getViewport({scale:1}),vp=page.getViewport({scale:150/v.width}),c=document.createElement('canvas');
    c.width=vp.width;c.height=vp.height;await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;item.img=c.toDataURL('image/jpeg',.7);item.info=doc.numPages+(doc.numPages>1?' pages':' page');
    if((!input.multiple||main.dataset.tool==='compare')&&!cfg.pages){draw();item.views=[];for(let k=1;k<=Math.min(doc.numPages,THUMBS)&&files.includes(item);k++){const pg=await doc.getPage(k),vw=pg.getViewport({scale:140/pg.getViewport({scale:1}).width}),cv=document.createElement('canvas');cv.width=vw.width;cv.height=vw.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vw}).promise;item.views.push({img:cv.toDataURL('image/jpeg',.6),w:cv.width,h:cv.height,pw:vw.width/vw.scale});draw()}}
    await task.destroy();}
    catch(e){const locked=main.dataset.tool==='unlock'&&e?.name==='PasswordException';item.info=locked?'Password protected':'Cannot read this file';item.bad=!locked}draw();}
  async function pages(file,data){let task;const tiles=[];
    try{task=(await lib()).getDocument({data:data.slice(0),isEvalSupported:false});const doc=await task.promise,my={file,data,tiles};files=[my];const box_=$('.range');if(box_)box_.value='';
      for(let n=1;n<=doc.numPages;n++)tiles.push({n,on:true,rot:0});draw();
      for(const t of tiles){if(files[0]!==my||t.n>THUMBS)break;const pg=await doc.getPage(t.n),vp=pg.getViewport({scale:140/pg.getViewport({scale:1}).width}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
        await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;t.img=c.toDataURL('image/jpeg',.6);const box=$(`[data-n="${t.n}"] .thumb`);if(box&&files[0]===my)box.innerHTML=`<img alt="" src="${t.img}">`}}
    catch{files=[];draw();msg('Cannot read this file. It may be password protected or damaged.')}
    finally{task?.destroy()}}
  // "1-3, 5" -> [[0,1,2],[4]]; null when any part is not a real page or range.
  function ranges(){const max=files[0]?.tiles?.length,out=[];for(const part of ($('.range')?.value||'').split(',')){const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)return null;const a=+m[1],z=+(m[2]||a);if(a<1||z<a||z>max)return null;out.push(Array.from({length:z-a+1},(_,i)=>a-1+i))}return out}
  main.addEventListener('input',e=>{if(!e.target.matches('.range')||!files[0]?.tiles)return;const v=e.target.value.trim(),r=v&&ranges();if(r){const on=new Set(r.flat());files[0].tiles.forEach((t,i)=>t.on=on.has(i))}drawPages();const bad=v&&!r;if(bad)$('.go').disabled=true;msg(bad?`Use page numbers from 1 to ${files[0].tiles.length}, like 1-3, 5.`:'')});
  const turn=r=>r?` style="transform:rotate(${r}deg)${r%180?' scale(.75)':''}"`:'';
  function drawGrid(){const t=files[0].tiles,org=main.dataset.tool==='organize',btn=(a,i,s,label,off)=>`<button data-a="${a}" data-i="${i}" aria-label="${label}"${off?' disabled':''}>${s}</button>`;
    $('.files').replaceChildren(...t.map((p,i)=>{const li=document.createElement('li');li.dataset.n=p.n;li.innerHTML=`<div class="thumb"${turn(p.rot)}>${p.img?`<img alt="" src="${p.img}">`:''}</div><small>Page ${p.n}</small><div>${org?btn('gup',i,'◀','Move earlier',!i):''}${btn('grot',i,'⟳','Rotate 90 degrees')}${org?btn('gdel',i,'✕','Delete page',t.length<2)+btn('gdown',i,'▶','Move later',i===t.length-1):''}</div>`;
      if(org){li.draggable=true;li.ondragstart=e=>e.dataTransfer.setData('i',i);li.ondrop=e=>{const from=e.dataTransfer.getData('i');if(from==='')return;e.preventDefault();e.stopPropagation();t.splice(i,0,...t.splice(+from,1));drawGrid()}}return li}));
    $('.count')&&($('.count').textContent=`${t.length} pages`);$('.go').disabled=false}
  function drawPages(){if(cfg.grid)return drawGrid();const t=files[0].tiles;$('.files').replaceChildren(...t.map(p=>{const li=document.createElement('li');li.dataset.n=p.n;
      li.innerHTML=`<button class="page" data-a="toggle" data-i="${p.n-1}" aria-pressed="${p.on}"><span class="thumb">${p.img?`<img alt="" src="${p.img}">`:''}</span>Page ${p.n}</button>`;return li}));
    const k=t.filter(p=>p.on).length;$('.count').textContent=`${k} of ${t.length} pages selected`;$('.go').disabled=!k;}
  function draw(){if(cfg.pages&&files.length){step('preview');return drawPages()}step(files.length?'preview':'upload');$('.files').replaceChildren(...files.map((f,i)=>{const li=document.createElement('li');if(f.bad)li.className='bad';
      li.innerHTML=`<div class="thumb">${f.img?`<img alt="" src="${f.img}">`:''}</div><b></b><small>${f.info||'Reading…'}</small><div><button data-a="up" data-i="${i}" aria-label="Move earlier" ${i?'':'disabled'}>◀</button><button data-a="del" data-i="${i}" aria-label="Remove">✕</button>${/^(merge|jpg-to-pdf|scan-to-pdf)$/.test(main.dataset.tool)?`<button data-a="rot" data-i="${i}" aria-label="Rotate 90 degrees">⟳</button>`:''}<button data-a="down" data-i="${i}" aria-label="Move later" ${i<files.length-1?'':'disabled'}>▶</button></div>`;
      const im=li.querySelector('img');if(im&&f.rot){im.style.transform=`rotate(${f.rot}deg)`;if(f.rot%180)im.style.maxWidth=im.style.maxHeight='128px'}
      li.querySelector('b').textContent=f.file.name;li.querySelector('b').translate=false;li.draggable=true;li.ondragstart=e=>e.dataTransfer.setData('i',i);
      li.ondrop=e=>{const from=e.dataTransfer.getData('i');if(from==='')return;e.preventDefault();e.stopPropagation();files.splice(i,0,...files.splice(+from,1));draw()};return li}));
    if(main.dataset.tool==='compare'&&files.length>1&&files[0].views&&files[1].views)$('.files').append(sideBySide());const v=!cfg.base||input.multiple?null:files[0]?.views;if(v&&(v.length>1||/^(watermark|page-numbers|unlock|crop|edit|sign)$/.test(main.dataset.tool)))$('.files').append(...v.map(overlay));
    if(IMG.test(main.dataset.tool)&&files[0]?.img)$('.files').append(stage(files[0]));
    if(files[0]?.html){const li=document.createElement('li');li.className='liveview';li.innerHTML='<iframe class="docview" sandbox="" title="Content preview"></iframe><small>Content preview. The final layout can differ.</small>';li.querySelector('iframe').srcdoc=files[0].html;$('.files').append(li)}
    sizeUi();const go=$('.go');if(go)go.disabled=files.length<cfg.min||files.some(f=>f.bad||!f.info);}
  function overlay(p,k){const li=document.createElement('li'),id=main.dataset.tool,val=n=>$(`[name=${n}]`)?.value||'';li.className='view';li.innerHTML=`<div class="pv" style="width:${p.w}px"><img alt="" src="${p.img}"><span></span></div><small>Page ${k+1}</small>`;const s=li.querySelector('span'),pos=val('position').toLowerCase();s.translate=false;
    if(id==='watermark'){s.textContent=val('text');s.className='wm '+(/top|bottom/.test(pos)?pos:'center');s.style.opacity=Math.min(.9,Math.max(.05,parseFloat(val('opacity')||.3)));s.style.fontSize=.07*Math.min(p.w,p.h)+'px'}
    else if(id==='page-numbers'){s.textContent=(parseInt(val('startFrom'),10)||1)+k;s.className='num '+(pos||'bottom-center')}
    else if(id==='crop'){s.remove();const pv=li.querySelector('.pv'),box=document.createElement('i');box.className='cropbox';pv.append(box);insets(box);drag(pv)}
    else if(id==='edit'||id==='sign')mark(li.querySelector('.pv'),s,p,k);return li}
  const num=n=>Math.min(100,Math.max(0,parseFloat($(`[name=${n}]`).value)||0)),set=(n,v)=>$(`[name=${n}]`).value=v;
  const insets=box=>Object.assign(box.style,{left:num('cropLeft')+'%',right:num('cropRight')+'%',top:num('cropTop')+'%',bottom:num('cropBottom')+'%'});
  const point=(el,e)=>{const r=el.getBoundingClientRect(),c=v=>Math.round(Math.min(100,Math.max(0,v*100)));return [c((e.clientX-r.left)/r.width),c((e.clientY-r.top)/r.height)]};
  function drag(pv){pv.style.touchAction='none';pv.onpointerdown=e=>{e.preventDefault();const a=point(pv,e);pv.setPointerCapture(e.pointerId);
    pv.onpointermove=ev=>{const b=point(pv,ev);if(a[0]===b[0]||a[1]===b[1])return;set('cropLeft',Math.min(a[0],b[0]));set('cropRight',100-Math.max(a[0],b[0]));set('cropTop',Math.min(a[1],b[1]));set('cropBottom',100-Math.max(a[1],b[1]));main.querySelectorAll('.cropbox').forEach(insets)};
    pv.onpointerup=pv.onpointercancel=()=>pv.onpointermove=null}}
  // edit and sign: click a page to place the text there
  function mark(pv,s,p,k){const id=main.dataset.tool,sign=id==='sign',want=($('[name=page]')?.value||'').trim().toLowerCase(),last=files[0].views.length,page=sign?parseInt(want,10)||last:want||'1';
    pv.style.cursor='crosshair';pv.onclick=e=>{const [x,y]=point(pv,e);set('x',x);set('y',y);set('page',k+1);draw()};
    if(!(page==='all'||Math.min(last,parseInt(page,10))===k+1))return s.remove();
    s.className='mark';s.textContent=$(`[name=${sign?'signatureText':'text'}]`).value||(sign?'Signed':'');const scale=p.w/p.pw;s.style.fontSize=(sign?26:parseFloat($('[name=fontSize]').value)||14)*scale+'px';
    const x=$('[name=x]').value,y=$('[name=y]').value;if(sign&&!x&&!y)Object.assign(s.style,{right:40*scale+'px',bottom:36*scale+'px'});else Object.assign(s.style,{left:(x===''?50:num('x'))+'%',bottom:100-(y===''?50:num('y'))+'%'})}
  main.addEventListener('input',()=>{if(/^(watermark|page-numbers|crop|edit|sign)$/.test(main.dataset.tool)&&files[0]?.views)draw()});
  const IMG=/^(crop-image|resize-image|image-filters|background-remover)$/,SIZES={'1:1':[1080,1080],'16:9':[1920,1080],a4:[2480,3508],hd:[1920,1080]},CSS={grayscale:'grayscale(1)',sepia:'sepia(1)',blur:'blur(2px)',brighten:'brightness(1.3)',contrast:'contrast(1.5)',invert:'invert(1)'};
  const pct=(n,d)=>{const v=parseFloat($(`[name=${n}]`).value);return Number.isFinite(v)?Math.min(100,Math.max(0,v)):d};
  const place=box=>Object.assign(box.style,{left:pct('x',0)+'%',top:pct('y',0)+'%',width:pct('width',100)+'%',height:pct('height',100)+'%'});
  function stage(f){const id=main.dataset.tool,li=document.createElement('li');li.className='liveview';li.innerHTML=`<div class="frame"><img alt="" src="${f.img}" draggable="false">${id==='crop-image'?'<i class="cropbox"></i>':''}</div><small></small>`;
    const img=li.querySelector('img'),cap=li.querySelector('small'),show=()=>{const W=img.naturalWidth,H=img.naturalHeight;
      if(id==='crop-image'){place(li.querySelector('i'));cap.textContent=`Drag on the picture to choose the area · ${Math.floor(W*pct('width',100)/100)} × ${Math.floor(H*pct('height',100)/100)} px`}
      else if(id==='resize-image'){const [w,h]=SIZES[$('[name=preset]').value]||[parseInt($('[name=width]').value,10)||W,parseInt($('[name=height]').value,10)||H];img.style.aspectRatio=`${w}/${h}`;img.style.width=`min(100%, ${420*w/h}px)`;cap.textContent=`${W} × ${H} px → ${w} × ${h} px`}
      else if(id==='background-remover'){cap.textContent='Original picture. The background is removed on your device.'}
      else{const k=$('[name=filter]').value;img.style.filter=CSS[k]||'';cap.textContent=CSS[k]?'Preview is approximate':'No live preview for this filter'}};
    img.onload=show;
    if(id==='crop-image'){const fr=li.querySelector('.frame');fr.style.touchAction='none';fr.onpointerdown=e=>{e.preventDefault();const r=fr.getBoundingClientRect(),at=ev=>[Math.round(Math.min(100,Math.max(0,(ev.clientX-r.left)/r.width*100))),Math.round(Math.min(100,Math.max(0,(ev.clientY-r.top)/r.height*100)))],a=at(e);fr.setPointerCapture(e.pointerId);
        fr.onpointermove=ev=>{const b=at(ev);if(a[0]===b[0]||a[1]===b[1])return;const set=(n,v)=>$(`[name=${n}]`).value=v;set('x',Math.min(a[0],b[0]));set('y',Math.min(a[1],b[1]));set('width',Math.abs(a[0]-b[0]));set('height',Math.abs(a[1]-b[1]));show()};fr.onpointerup=fr.onpointercancel=()=>fr.onpointermove=null}}
    return li}
  main.addEventListener('input',()=>{if(IMG.test(main.dataset.tool)&&files[0]?.img)draw()});
  // Read-only look at Word, Excel and HTML content: no scripts run and nothing is fetched.
  async function docHtml(file){const ext=file.name.split('.').pop().toLowerCase();let body;
    if(ext==='docx'){await script(CDN+'mammoth@1.9.0/mammoth.browser.min.js');body=(await window.mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()})).value}
    else if(ext==='xlsx'||ext==='xls'){await script(CDN+'xlsx@0.18.5/dist/xlsx.full.min.js');const X=window.XLSX,b=X.read(await file.arrayBuffer(),{sheetRows:100});body=X.utils.sheet_to_html(b.Sheets[b.SheetNames[0]])}
    else if(ext==='html'||ext==='htm')body=await file.text();
    else if(ext==='pptx'){await script(CDN+'jszip@3.10.1/dist/jszip.min.js');const z=await window.JSZip.loadAsync(file),num=n=>+n.match(/\d+/)[0],names=Object.keys(z.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>num(a)-num(b)).slice(0,100),esc=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
      body='';for(const [i,n] of names.entries()){const x=new DOMParser().parseFromString(await z.file(n).async('string'),'application/xml');body+=`<section style="border:1px solid #ccc;padding:8px 12px;margin-bottom:10px"><b>Slide ${i+1}</b>${[...x.getElementsByTagName('a:p')].map(p=>`<p>${esc(p.textContent)}</p>`).join('')}</section>`}}else return '';
    return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>body{font:14px sans-serif;background:#fff;color:#111;padding:12px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}img{max-width:100%}</style>${body}`}
  function sideBySide(){const li=document.createElement('li'),[a,b]=files,n=Math.max(a.views.length,b.views.length),cell=(f,k)=>f.views[k]?`<img alt="" src="${f.views[k].img}">`:'<span>No page</span>';li.className='liveview';
    li.innerHTML=`<div class="cmpgrid">${Array.from({length:n},(_,k)=>`<figure>${cell(a,k)}<small>First · page ${k+1}</small></figure><figure>${cell(b,k)}<small>Second · page ${k+1}</small></figure>`).join('')}</div>`;return li}
  // unlock: show the pages once the typed password opens the file
  let tried=0;main.addEventListener('input',async e=>{const item=files[0];if(main.dataset.tool!=='unlock'||e.target.name!=='password'||!item||item.file.size>BIG)return;const my=++tried,password=e.target.value;let task;
    try{task=(await lib()).getDocument({data:await item.file.arrayBuffer(),password,isEvalSupported:false});const doc=await task.promise,views=[];for(let k=1;k<=Math.min(doc.numPages,THUMBS)&&my===tried;k++){const pg=await doc.getPage(k),vp=pg.getViewport({scale:140/pg.getViewport({scale:1}).width}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;views.push({img:c.toDataURL('image/jpeg',.6),w:c.width,h:c.height})}
      if(my===tried&&files[0]===item){item.views=views;draw()}}
    catch{if(my===tried&&item.views){item.views=null;draw()}}finally{task?.destroy()}});
  // Every load or run is a numbered job; Cancel bumps the number so late results are ignored.
  let job=0,abort=null,running=Promise.resolve();
  // No size or count limit. Device memory only decides how much preview work is done.
  const MB=1048576,LOW=(navigator.deviceMemory||4)<=4,BIG=(LOW?100:300)*MB,THUMBS=LOW?40:100;
  // Engines that run correctly in engine-worker.js, and engines that already use WorkerPool.
  const OWN=new Set(['compress','protect','unlock','repair','jpg-to-pdf','crop-image','resize-image','image-filters']),FILES=new Set(['image-compressor','image-converter','zip-builder']),POOL=new Set([...FILES,'pdf-to-word','word-to-pdf','workflow','rotate','organize','crop','page-numbers','watermark','sign','edit','compare']);
  let queue=Promise.resolve();
  const cancel=()=>{job++;abort?.();abort=null;worker?.terminate();worker=null;window.WorkerPool?.terminateAll?.()};
  const guard=work=>new Promise((res,rej)=>{abort=()=>rej(Error('cancelled'));work.then(res,rej)});
  const stop=document.createElement('button');stop.className='link';stop.dataset.a='cancel';stop.textContent='Cancel';$('[data-step=busy]')?.append(stop);
  // Keeps the animation on screen long enough to be seen on very small files.
  const hold=began=>new Promise(res=>setTimeout(res,Math.max(0,900-(Date.now()-began))));
  const show=progress(main),named=()=>files.length>1?files.length+' files':files[0]?.file.name||'';
  const bar=(pct,label,detail=named())=>show(pct,label,detail);
  // Fetch the engine while the files open. A failure here stays quiet: processing loads it again and reports it.
  const warm=()=>{const id=main.dataset.tool;if(!cfg.base)return;return(OWN.has(id)?fetch(/^(un)?(protect|lock)$/.test(id)?'/shell/qpdf-worker.js':id==='compress'?'/shell/compress-worker.js':'/shell/engine-worker.js'):FILES.has(id)?import('/shell/files.js'):id==='ocr'?import('/shell/ocr.js'):id==='word-to-pdf'?import('/shell/word2pdf.js'):load()).catch(()=>{})};
  const read=async(file,on)=>{const r=file.stream().getReader();let n=0;for(;;){const {done,value}=await r.read();if(done)return;n+=value.length;on(n)}};
  async function add(list){let ok=[...list].filter(ok_);const notes=ok.length<list.length?[`Only ${exts.join(', ')} files can be added.`]:[];
    const my=++job,good=[];
    for(const f of ok){const bad=await problem(f);bad?notes.push(bad):good.push(f)}
    if(good.reduce((t,f)=>t+f.size,0)>BIG)notes.push('Large files: this can be slow, and your device may run out of memory.');
    if(my!==job)return;ok=good;const note=[...new Set(notes)].join(' ');msg(note);if(!ok.length)return;clearResult();if(cfg.pages||!input.multiple){ok.length=1;files=[]}
    if(!cfg.base)engine();if(ok.some(f=>/\.pdf$/i.test(f.name)))lib();const total=ok.reduce((s,f)=>s+f.size,0)||1;let done=0;
    const ready=warm();let k=0;
    try{for(const file of ok){const text=ok.length>1?`Opening file ${++k} of ${ok.length}`:'Opening file',at=n=>my===job&&bar((done+n)/total*90,text,file.name);at(0);await read(file,at);if(my!==job)return;done+=file.size;at(0);if(cfg.pages){bar(95,'Preparing pages',file.name);await ready;return pages(file,await file.arrayBuffer())}const item={file};files.push(item);thumb(item)}
      if(my!==job)return;bar(95,'Preparing the tool');await ready;}
    catch{msg('A file could not be read.')}if(my===job)draw();}
  function reset(){cancel();clearResult();files=[];$('input').value='';msg('');draw();}
  const scripts=new Map(),script=src=>scripts.get(src)||scripts.set(src,new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>{s.remove();scripts.delete(src);rej(Error('A tool file could not load.'))};document.head.append(s)})).get(src);
  // The worker pool refuses to run without runtime-security.js, so it loads first.
  const load=async()=>{await script('/js/runtime-security.js');await script('/js/browser-tools.js')};
  // Tools that reuse the existing browser engine. Progress is indeterminate: the engine reports none.
  const human=n=>n<MB?Math.ceil(n/1024)+' KB':n<1024*MB?(n/MB).toFixed(2)+' MB':(n/1024/MB).toFixed(2)+' GB';
  const target=()=>Math.floor(Number($('.amount').value)*Number($('.unit').value));
  // Returns why the custom size cannot be used, or '' when it can.
  function sizeProblem(){if($('[name=level]')?.value!=='custom'||!files[0])return '';const t=target(),now=files[0].file.size;
    if(!(t>0))return 'Enter the size you want.';return t>=now?`Your file is ${human(now)}. Enter a smaller size.`:''}
  function sizeUi(){const box=$('.custom');if(!box)return;box.hidden=$('[name=level]').value!=='custom';$('.current').textContent=files[0]?`Current size: ${human(files[0].file.size)}`:'';
    msg(box.hidden||$('.amount').value===''?'':sizeProblem())}
  main.addEventListener('input',sizeUi);
  async function runEngine(){const bad=sizeProblem();if(bad)return msg(bad);const asked=$('[name=level]')?.value==='custom'?target():0,my=++job;msg('');show(null,'Processing…',named());const began=Date.now(),clock=setInterval(()=>{if(my!==job||$('[data-step=busy]').hidden)return clearInterval(clock);if(!$('progress').hasAttribute('value'))$('.label').textContent=`Processing… ${Math.round((Date.now()-began)/1000)}s`},1000);
    try{const id_=main.dataset.tool,opts={};if(id_==='translate'&&!$('.consent').checked){step('preview');return msg('Tick the box to allow translation first.')}if(id_==='background-remover')await script('/js/bg-ai-engine.js').catch(()=>{});main.querySelectorAll('[name]').forEach(e=>{if(e.value!=='')opts[e.name]=e.value});
      if(opts.level==='custom')opts.target=target();if(id_==='jpg-to-pdf')opts.rotations=files.map(f=>f.rot||0).join(',');
      const input_=main.dataset.tool==='scan-to-pdf'?await Promise.all(files.map(turned)):files.map(f=>f.file);if(my!==job)return;
      const was=files[0].file.size,id=main.dataset.tool,work=OWN.has(id)?new Promise((res,rej)=>{worker=new Worker(/^(un)?(protect|lock)$/.test(id)?'/shell/qpdf-worker.js':id==='compress'?'/shell/compress-worker.js':'/shell/engine-worker.js');worker.onmessage=({data})=>data.pct!==undefined?my===job&&bar(data.pct,'Compressing'):data.error?rej(Error(data.error)):res(data);worker.onerror=()=>rej(Error('The tool could not start.'));worker.postMessage({id,files:input_,opts})}):FILES.has(id)?import('/shell/files.js').then(m=>m.run(id,input_,opts,()=>my!==job,pct=>my===job&&bar(pct,'Processing'))):id==='ocr'?import('/shell/ocr.js').then(m=>m.convert(input_[0],opts,()=>my!==job,pct=>my===job&&bar(pct,'Reading'))):id==='word-to-pdf'?import('/shell/word2pdf.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):id==='pdf-to-powerpoint'?import('/shell/pdf2pptx.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):id==='powerpoint-to-pdf'?import('/shell/pptx2pdf.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):id==='excel-to-pdf'?import('/shell/excel2pdf.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):id==='pdf-to-excel'?import('/shell/pdf2excel.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):id==='pdf-to-word'?import('/shell/pdf2word.js').then(m=>m.convert(input_[0],()=>my!==job,pct=>my===job&&bar(pct,'Converting'))):load().then(()=>window.BrowserTools.process(id,input_,opts));
      const r=await guard(work);await hold(began);if(my!==job)return;worker?.terminate();worker=null;window.WorkerPool?.terminateAll?.();if(!r?.blob?.size)throw Error();
      const notes=[];if((id==='word-to-pdf'||id==='excel-to-pdf'||id==='powerpoint-to-pdf'||id==='pdf-to-powerpoint')&&r.skipped?.length)notes.push('not converted: '+r.skipped.join(', '));if(id==='compress'){const gain=Math.round((1-r.blob.size/was)*100);notes.push(gain>0?`${gain}% smaller than ${human(was)}`:'already well compressed, left unchanged');if(asked&&r.reached===false)notes.push(`${human(asked)} is not possible without blurring`)}if(r.scanned)notes.push(`${r.scanned} scanned page(s) kept as pictures; use OCR PDF for their text`);showResult(main,{blob:r.blob,name:r.filename,detail:notes.join(' · ')});files=[];step('done')}
    catch(e){if(my!==job)return;draw();msg(!/unlock|protect/.test(main.dataset.tool)&&/password|encrypt/i.test(e?.message)?'This file is password protected. Unlock it first.':'Could not finish: '+(e?.message||'check the file and options.'))}}
  async function run(){const my=++job;msg('');const sel=files[0].tiles?.filter(t=>t.on).map(t=>t.n-1),rot=cfg.grid?files[0].tiles.map(t=>t.rot):null,each=!!$('[value=each]')?.checked,split_=!!$('[value=ranges]')?.checked,groups=split_?$('.range').value.trim()&&ranges():null;if(split_&&!groups)return msg('Enter page ranges first, like 1-3, 5.');const zip=each||split_;bar(0,cfg.busy);const began=Date.now();
    try{const inputs=files.map(f=>f.file),name=zip?'pages.zip':cfg.out;
      const out=await guard(new Promise((res,rej)=>{const w=engine();w.onmessage=e=>e.data.pct!==undefined?bar(e.data.pct,cfg.busy):e.data.error?rej(Error(e.data.error)):res(e.data.out);w.onerror=()=>rej(Error('engine'));w.postMessage(sel?{data:inputs[0],sel,each,groups,rot}:main.dataset.tool==='merge'?{files:inputs,rot:files.map(f=>f.rot||0)}:inputs)}));if(my!==job)return;
      bar(100,cfg.busy);await hold(began);if(my!==job)return;showResult(main,{blob:new Blob([out],{type:zip?'application/zip':'application/pdf'}),name,detail:sel?sel.length+' pages':files.length+' files joined'});
      files=[];step('done');msg('');}
    catch(e){if(my!==job)return;draw();msg(/memory|allocation/i.test(e.message)?'Your device ran out of memory. Try fewer or smaller files.':'Could not finish. A file may be password protected or damaged.')}
    finally{if(my===job){worker?.terminate();worker=null}}}
  main.addEventListener('change',e=>{if(e.target.type!=='file')return;add(e.target.files);e.target.value=''});
  main.addEventListener('dragover',e=>e.preventDefault());
  main.addEventListener('drop',e=>{e.preventDefault();add(e.dataTransfer.files)});
  main.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i,a=b.dataset.a;
    if(a==='pick')$('input').click();else if(a==='go')(cfg.base?runEngine:run)();else if(a==='reset')reset();else if(a==='cancel'){const id=main.dataset.tool;if(cfg.base&&!OWN.has(id)&&!POOL.has(id)&&$('progress').position<0)return location.reload();cancel();draw();msg('Cancelled.')}
    else if(files[0]?.tiles&&cfg.grid&&/^(g|rotall|reverse)/.test(a)){const t=files[0].tiles;if(a==='grot')t[i].rot=(t[i].rot+90)%360;else if(a==='rotall')t.forEach(p=>p.rot=(p.rot+90)%360);else if(a==='reverse')t.reverse();else if(a==='gdel')t.splice(i,1);else{const j=a==='gup'?i-1:i+1;[t[i],t[j]]=[t[j],t[i]]}drawGrid()}
    else{if((a==='toggle'||a==='all'||a==='none')&&$('.range')){$('.range').value='';msg('')}if(a==='toggle'){files[0].tiles[i].on^=true}else if(a==='all'||a==='none')files[0].tiles.forEach(t=>t.on=a==='all');else if(a==='az'){const dir=b.dataset.dir==='1'?-1:1;files.sort((x,y)=>dir*x.file.name.localeCompare(y.file.name,undefined,{numeric:true}));b.dataset.dir=dir;b.textContent=dir>0?'Sort Z–A':'Sort A–Z'}else if(a==='rot')files[i].rot=((files[i].rot||0)+90)%360;else if(a==='del')files.splice(i,1);else if(a){const j=a==='up'?i-1:i+1;[files[i],files[j]]=[files[j],files[i]]}draw()}});
  restoreResult(main);
  return ()=>{cancel();releaseResult()};
}
