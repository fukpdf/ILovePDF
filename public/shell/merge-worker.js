// Merge with qpdf (WebAssembly). Streams are kept as they are (no recompression)
// and the result is page-counted before it is handed back.
const BASE='/vendor/@neslinesli93/qpdf-wasm@0.3.0/dist/';
let lines=[];console.log=s=>lines.push(s); // this build prints through console.log, bound at start-up
importScripts(BASE+'qpdf.js','/shell/bookmarks.js');
// Damaged file: rebuild it, and accept it only if every page and its content survived.
const repair=async bytes=>{
  importScripts('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
  const {PDFDocument,PDFName,PDFArray}=PDFLib,doc=await PDFDocument.load(bytes,{updateMetadata:false}),pages=doc.getPages();
  for(const page of pages){const c=page.node.get(PDFName.of('Contents'));if(!c)continue;const v=doc.context.lookup(c);
    if(!v||(v instanceof PDFArray&&v.asArray().some(r=>!doc.context.lookup(r))))throw new Error('lost content')}
  if(pages.length!==doc.getPageCount())throw new Error('lost pages');
  return doc.save();
};
onmessage=async({data:{files,rot}})=>{try{
  const q=await Module({locateFile:f=>BASE+f});
  // 0 = clean, 3 = finished with warnings (qpdf repaired a damaged file)
  const call=args=>{lines=[];let code;try{code=q.callMain(args)}catch(e){if(typeof e?.status!=='number')throw e;code=e.status}if(code!==0&&code!==3)throw new Error('A file is password protected or damaged.')};
  const count=path=>{call(['--show-npages',path]);const n=Number(lines[lines.length-1]);if(!(n>0))throw new Error('A file has no readable pages.');return n};
  // Inputs are mounted, not copied: qpdf reads them from the device's disk as it needs them.
  q.FS.mkdir('/in');q.FS.mount(q.WORKERFS,{blobs:files.map((data,i)=>({name:`${i}.pdf`,data}))},'/in');
  const args=['--empty','--stream-data=preserve','--pages'],turns={},marks=[];let total=0;
  for(let i=0;i<files.length;i++){let path=`/in/${i}.pdf`,n;
    try{n=count(path)}catch(e){
      try{path=`/fixed-${i}.pdf`;q.FS.writeFile(path,await repair(await files[i].arrayBuffer()));n=count(path)}
      catch(_){throw new Error(`${files[i].name} is password protected or too damaged to merge safely.`)}}
    args.push(path,'1-z');
    marks.push(...moveBookmarks(readBookmarks(q,call,path),p=>p===null||p>=n?undefined:total+p));
    if(rot[i])(turns[rot[i]%360]||(turns[rot[i]%360]=[])).push(`${total+1}-${total+n}`);
    total+=n;postMessage({pct:(i+1)/files.length*40})}
  args.push('--',...Object.entries(turns).filter(([a])=>a!=='0').map(([a,r])=>`--rotate=+${a}:${r.join(',')}`),'/out.pdf');
  call(args);writeBookmarks(q,call,'/out.pdf',marks);postMessage({pct:85});
  if(count('/out.pdf')!==total)throw new Error('The merged file failed the page check.');
  const bytes=q.FS.readFile('/out.pdf');postMessage({out:bytes},[bytes.buffer]);
}catch(e){postMessage({error:String(e?.message||e)})}};
