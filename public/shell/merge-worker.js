importScripts('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
onmessage=async e=>{try{const {files,rot}=e.data,out=await PDFLib.PDFDocument.create();
  for(let i=0;i<files.length;i++){const src=await PDFLib.PDFDocument.load(await files[i].arrayBuffer());(await out.copyPages(src,src.getPageIndices())).forEach(p=>{if(rot[i])p.setRotation(PDFLib.degrees((p.getRotation().angle+rot[i])%360));out.addPage(p)});files[i]=null;postMessage({pct:(i+1)/(files.length+1)*100})}
  const bytes=await out.save();postMessage({out:bytes},[bytes.buffer]);}catch(err){postMessage({error:String(err.message||err)})}};
