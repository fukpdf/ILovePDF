// One upload -> preview -> download screen. A tool differs only by its entry here.
const TOOLS={merge:{min:2,go:'Merge PDF',out:'merged.pdf'}};
const CDN='https://cdn.jsdelivr.net/npm/';
export function mount(main){
  const cfg=TOOLS[main.dataset.tool],$=s=>main.querySelector(s);let files=[],worker,url,pdfjs;
  const msg=t=>$('.msg').textContent=t;
  const engine=()=>worker||(worker=new Worker('/shell/merge-worker.js'));
  const lib=()=>pdfjs||(pdfjs=import(CDN+'pdfjs-dist@4.10.38/build/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=CDN+'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return m}));
  const step=n=>main.querySelectorAll('[data-step]').forEach(e=>e.hidden=e.dataset.step!==n);
  async function thumb(item){try{const m=await lib(),task=m.getDocument({data:await item.file.arrayBuffer(),isEvalSupported:false}),doc=await task.promise,page=await doc.getPage(1),v=page.getViewport({scale:1}),vp=page.getViewport({scale:150/v.width}),c=document.createElement('canvas');
    c.width=vp.width;c.height=vp.height;await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;item.img=c.toDataURL('image/jpeg',.7);item.info=doc.numPages+(doc.numPages>1?' pages':' page');await task.destroy();}
    catch{item.info='Cannot read this file';item.bad=true}draw();}
  function draw(){step(files.length?'preview':'upload');$('.files').replaceChildren(...files.map((f,i)=>{const li=document.createElement('li');if(f.bad)li.className='bad';
      li.innerHTML=`<div class="thumb">${f.img?`<img alt="" src="${f.img}">`:''}</div><b></b><small>${f.info||'Reading…'}</small><div><button data-a="up" data-i="${i}" aria-label="Move earlier" ${i?'':'disabled'}>◀</button><button data-a="del" data-i="${i}" aria-label="Remove">✕</button><button data-a="down" data-i="${i}" aria-label="Move later" ${i<files.length-1?'':'disabled'}>▶</button></div>`;
      li.querySelector('b').textContent=f.file.name;return li}));
    $('.go').disabled=files.length<cfg.min||files.some(f=>f.bad||!f.info);}
  function add(list){const ok=[...list].filter(f=>/\.pdf$/i.test(f.name));msg(ok.length<list.length?'Only PDF files can be added.':'');if(!ok.length)return;
    engine();for(const file of ok){const item={file};files.push(item);thumb(item)}draw();}
  function reset(){worker?.terminate();worker=null;if(url)URL.revokeObjectURL(url);url=null;files=[];$('input').value='';msg('');draw();}
  async function run(){$('.go').disabled=true;msg('Merging…');
    try{const buffers=await Promise.all(files.map(f=>f.file.arrayBuffer()));
      const out=await new Promise((res,rej)=>{const w=engine();w.onmessage=e=>e.data.error?rej(Error(e.data.error)):res(e.data.out);w.onerror=()=>rej(Error('engine'));w.postMessage(buffers,buffers)});
      url=URL.createObjectURL(new Blob([out],{type:'application/pdf'}));const a=$('.dl');a.href=url;a.download=cfg.out;files=[];step('done');msg('');}
    catch{msg('Could not merge. A file may be password protected or damaged.');$('.go').disabled=false}
    finally{worker?.terminate();worker=null}}
  main.addEventListener('change',e=>{add(e.target.files);e.target.value=''});
  main.addEventListener('dragover',e=>e.preventDefault());
  main.addEventListener('drop',e=>{e.preventDefault();add(e.dataTransfer.files)});
  main.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i,a=b.dataset.a;
    if(a==='pick')$('input').click();else if(a==='go')run();else if(a==='reset')reset();
    else{if(a==='del')files.splice(i,1);else{const j=a==='up'?i-1:i+1;[files[i],files[j]]=[files[j],files[i]]}draw()}});
  return reset;
}
