// One upload -> preview -> download screen. A tool differs only by its entry here.
const TOOLS={merge:{min:2,go:'Merge PDF',out:'merged.pdf'}};
const CDN='https://cdn.jsdelivr.net/npm/';
export function mount(main){
  const cfg=TOOLS[main.dataset.tool],$=s=>main.querySelector(s);let files=[],worker,url,pdfjs;
  const msg=t=>$('.msg').textContent=t;
  const engine=()=>worker||(worker=new Worker('/shell/merge-worker.js'));
  const lib=()=>pdfjs||(pdfjs=import(CDN+'pdfjs-dist@4.10.38/build/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=CDN+'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return m}));
  const step=n=>main.querySelectorAll('[data-step]').forEach(e=>e.hidden=e.dataset.step!==n);
  async function thumb(item){try{const m=await lib(),task=m.getDocument({data:item.data.slice(0),isEvalSupported:false}),doc=await task.promise,page=await doc.getPage(1),v=page.getViewport({scale:1}),vp=page.getViewport({scale:150/v.width}),c=document.createElement('canvas');
    c.width=vp.width;c.height=vp.height;await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;item.img=c.toDataURL('image/jpeg',.7);item.info=doc.numPages+(doc.numPages>1?' pages':' page');await task.destroy();}
    catch{item.info='Cannot read this file';item.bad=true}draw();}
  function draw(){step(files.length?'preview':'upload');$('.files').replaceChildren(...files.map((f,i)=>{const li=document.createElement('li');if(f.bad)li.className='bad';
      li.innerHTML=`<div class="thumb">${f.img?`<img alt="" src="${f.img}">`:''}</div><b></b><small>${f.info||'Reading…'}</small><div><button data-a="up" data-i="${i}" aria-label="Move earlier" ${i?'':'disabled'}>◀</button><button data-a="del" data-i="${i}" aria-label="Remove">✕</button><button data-a="down" data-i="${i}" aria-label="Move later" ${i<files.length-1?'':'disabled'}>▶</button></div>`;
      li.querySelector('b').textContent=f.file.name;li.draggable=true;li.ondragstart=e=>e.dataTransfer.setData('i',i);
      li.ondrop=e=>{const from=e.dataTransfer.getData('i');if(from==='')return;e.preventDefault();e.stopPropagation();files.splice(i,0,...files.splice(+from,1));draw()};return li}));
    $('.go').disabled=files.length<cfg.min||files.some(f=>f.bad||!f.info);}
  const bar=(pct,label)=>{step('busy');$('progress').value=pct;$('.label').textContent=label+' '+Math.round(pct)+'%'};
  const read=(file,on)=>new Promise((res,rej)=>{const r=new FileReader();r.onprogress=e=>on(e.loaded);r.onload=()=>res(r.result);r.onerror=rej;r.readAsArrayBuffer(file)});
  async function add(list){const ok=[...list].filter(f=>/\.pdf$/i.test(f.name));msg(ok.length<list.length?'Only PDF files can be added.':'');if(!ok.length)return;
    engine();lib();const total=ok.reduce((s,f)=>s+f.size,0)||1;let done=0;
    try{for(const file of ok){const data=await read(file,n=>bar((done+n)/total*100,'Loading files'));done+=file.size;bar(done/total*100,'Loading files');const item={file,data};files.push(item);thumb(item)}}
    catch{msg('A file could not be read.')}draw();}
  function reset(){worker?.terminate();worker=null;if(url)URL.revokeObjectURL(url);url=null;files=[];$('input').value='';msg('');draw();}
  async function run(){msg('');bar(0,'Merging');
    try{const buffers=files.map(f=>f.data.slice(0));
      const out=await new Promise((res,rej)=>{const w=engine();w.onmessage=e=>e.data.pct!==undefined?bar(e.data.pct,'Merging'):e.data.error?rej(Error(e.data.error)):res(e.data.out);w.onerror=()=>rej(Error('engine'));w.postMessage(buffers,buffers)});
      url=URL.createObjectURL(new Blob([out],{type:'application/pdf'}));const a=$('.dl');a.href=url;a.download=cfg.out;const n=files.length,kb=out.byteLength/1024;
      $('.info').textContent=`${cfg.out} · ${n} files joined · ${kb<1024?Math.max(1,Math.round(kb))+' KB':(kb/1024).toFixed(1)+' MB'}`;files=[];step('done');msg('');}
    catch{draw();msg('Could not merge. A file may be password protected or damaged.')}
    finally{worker?.terminate();worker=null}}
  main.addEventListener('change',e=>{add(e.target.files);e.target.value=''});
  main.addEventListener('dragover',e=>e.preventDefault());
  main.addEventListener('drop',e=>{e.preventDefault();add(e.dataTransfer.files)});
  main.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i,a=b.dataset.a;
    if(a==='pick')$('input').click();else if(a==='go')run();else if(a==='reset')reset();
    else{if(a==='az')files.sort((x,y)=>x.file.name.localeCompare(y.file.name,undefined,{numeric:true}));else if(a==='del')files.splice(i,1);else if(a){const j=a==='up'?i-1:i+1;[files[i],files[j]]=[files[j],files[i]]}draw()}});
  return reset;
}
