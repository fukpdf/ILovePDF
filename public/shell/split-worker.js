// Split, organize and rotate with qpdf (WebAssembly). Pages that are left out
// are not carried into the result, and every output is page-counted.
let lines=[];console.log=s=>lines.push(s); // this build prints through console.log, bound at start-up
const BASE='/vendor/@neslinesli93/qpdf-wasm@0.3.0/dist/';
importScripts(BASE+'qpdf.js','/shell/bookmarks.js');
// 1,2,3,7,6 -> "1-3,7,6"
const spec=ids=>{const out=[];for(let i=0;i<ids.length;){let j=i;while(ids[j+1]===ids[j]+1)j++;out.push(j>i?`${ids[i]+1}-${ids[j]+1}`:`${ids[i]+1}`);i=j+1}return out.join(',')};
// Damaged file: rebuild it, and accept it only if every page and its content survived.
const repair=async bytes=>{
  importScripts('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
  const {PDFDocument,PDFName,PDFArray}=PDFLib,doc=await PDFDocument.load(bytes,{updateMetadata:false}),pages=doc.getPages();
  for(const page of pages){const c=page.node.get(PDFName.of('Contents'));if(!c)continue;const v=doc.context.lookup(c);
    if(!v||(v instanceof PDFArray&&v.asArray().some(r=>!doc.context.lookup(r))))throw new Error('lost content')}
  if(pages.length!==doc.getPageCount())throw new Error('lost pages');
  return doc.save();
};
onmessage=async({data:{data,sel,each,groups,rot}})=>{try{
  const q=await Module({locateFile:f=>BASE+f});
  const call=args=>{lines=[];let code;try{code=q.callMain(args)}catch(e){if(typeof e?.status!=='number')throw e;code=e.status}if(code!==0&&code!==3)throw new Error('This file is password protected or damaged.')};
  const count=path=>{call(['--show-npages',path]);return Number(lines[lines.length-1])};
  const take=path=>{const b=q.FS.readFile(path);q.FS.unlink(path);return b};
  // rot[i] turns the i-th page of the output
  let marks=[];
  let src='/src/in.pdf';
  const make=(ids,path,turn)=>{const turns={};ids.forEach((_,i)=>{const a=turn?.[i]%360;if(a)(turns[a]||(turns[a]=[])).push(i)});
    call(['--empty','--stream-data=preserve','--object-streams=generate','--pages',src,spec(ids),'--',...Object.entries(turns).map(([a,p])=>`--rotate=+${a}:${spec(p)}`),path]);
    const at=new Map();ids.forEach((id,i)=>at.has(id)||at.set(id,i));
    writeBookmarks(q,call,path,moveBookmarks(marks,p=>at.get(p)),['--object-streams=generate']);
    if(count(path)!==ids.length)throw new Error('The result failed the page check.')};
  q.FS.mkdir('/src');q.FS.mount(q.WORKERFS,{blobs:[{name:'in.pdf',data}]},'/src'); // read from disk, not copied
  try{if(!(count(src)>0))throw 0}catch(_){
    try{q.FS.writeFile(src='/in.pdf',await repair(await data.arrayBuffer()));if(!(count(src)>0))throw 0}
    catch(__){throw new Error('This file is password protected or too damaged to process safely.')}}
  postMessage({pct:15});
  // one-page files do not need an outline
  if(!each||groups)marks=readBookmarks(q,call,src);
  if(!(each||groups)){make(sel,'/out.pdf',rot);const out=take('/out.pdf');return postMessage({out},[out.buffer])}
  importScripts('/vendor/jszip@3.10.1/dist/jszip.min.js');const zip=new JSZip();
  const add=(g,i,bytes)=>{const base=g.length>1?`pages-${g[0]+1}-${g[g.length-1]+1}`:`page-${g[0]+1}`;zip.file(zip.file(base+'.pdf')?`${base}-${i+1}.pdf`:base+'.pdf',bytes)};
  if(!groups){ // one file per page: a single qpdf pass writes them all
    make(sel,'/sel.pdf',rot);q.FS.mkdir('/parts');call(['--stream-data=preserve','--split-pages=1','/sel.pdf','/parts/p-%d.pdf']);
    const names=q.FS.readdir('/parts').filter(n=>n.endsWith('.pdf')).sort((a,b)=>a.match(/\d+/)[0]-b.match(/\d+/)[0]);
    if(names.length!==sel.length)throw new Error('The result failed the page check.');
    names.forEach((n,i)=>add([sel[i]],i,take('/parts/'+n)));
  }else for(let i=0;i<groups.length;i++){make(groups[i],'/g.pdf');add(groups[i],i,take('/g.pdf'));postMessage({pct:15+(i+1)/groups.length*70})}
  postMessage({pct:90});const out=await zip.generateAsync({type:'uint8array'});postMessage({out},[out.buffer]);
}catch(e){postMessage({error:String(e?.message||e)})}};
