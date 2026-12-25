importScripts('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js');
onmessage=async e=>{try{const out=await PDFLib.PDFDocument.create();
  for(let i=0;i<e.data.length;i++){const src=await PDFLib.PDFDocument.load(e.data[i]);(await out.copyPages(src,src.getPageIndices())).forEach(p=>out.addPage(p));e.data[i]=null;postMessage({pct:(i+1)/(e.data.length+1)*100})}
  const bytes=await out.save();postMessage({out:bytes},[bytes.buffer]);}catch(err){postMessage({error:String(err.message||err)})}};
