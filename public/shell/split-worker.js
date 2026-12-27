const CDN='/vendor/';
importScripts(CDN+'pdf-lib@1.17.1/dist/pdf-lib.min.js');
onmessage=async({data:{data,sel,each,groups,rot}})=>{try{const src=await PDFLib.PDFDocument.load(await data.arrayBuffer());
  const make=async ids=>{const d=await PDFLib.PDFDocument.create();(await d.copyPages(src,ids)).forEach((p,i)=>{if(rot?.[i])p.setRotation(PDFLib.degrees((p.getRotation().angle+rot[i])%360));d.addPage(p)});return d.save()};
  let out;if(each||groups){const list=groups||sel.map(i=>[i]);importScripts(CDN+'jszip@3.10.1/dist/jszip.min.js');const zip=new JSZip();
    for(let i=0;i<list.length;i++){const g=list[i],base=g.length>1?`pages-${g[0]+1}-${g[g.length-1]+1}`:`page-${g[0]+1}`;zip.file(zip.file(base+'.pdf')?`${base}-${i+1}.pdf`:base+'.pdf',await make(g));postMessage({pct:(i+1)/(list.length+1)*100})}out=await zip.generateAsync({type:'uint8array'})}
  else out=await make(sel);
  postMessage({out},[out.buffer]);}catch(e){postMessage({error:String(e.message||e)})}};
