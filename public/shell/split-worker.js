const CDN='https://cdn.jsdelivr.net/npm/';
importScripts(CDN+'pdf-lib@1.17.1/dist/pdf-lib.min.js');
onmessage=async({data:{data,sel,each}})=>{try{const src=await PDFLib.PDFDocument.load(data);
  const make=async ids=>{const d=await PDFLib.PDFDocument.create();(await d.copyPages(src,ids)).forEach(p=>d.addPage(p));return d.save()};
  let out;if(each){importScripts(CDN+'jszip@3.10.1/dist/jszip.min.js');const zip=new JSZip();
    for(let i=0;i<sel.length;i++){zip.file(`page-${sel[i]+1}.pdf`,await make([sel[i]]));postMessage({pct:(i+1)/(sel.length+1)*100})}out=await zip.generateAsync({type:'uint8array'})}
  else out=await make(sel);
  postMessage({out},[out.buffer]);}catch(e){postMessage({error:String(e.message||e)})}};
