// Merge with qpdf (WebAssembly). Streams are kept as they are (no recompression)
// and the result is page-counted before it is handed back.
const BASE='/vendor/@neslinesli93/qpdf-wasm@0.3.0/dist/';
let lines=[];console.log=s=>lines.push(s); // this build prints through console.log, bound at start-up
importScripts(BASE+'qpdf.js');
onmessage=async({data:{files,rot}})=>{try{
  const q=await Module({locateFile:f=>BASE+f});
  // 0 = clean, 3 = finished with warnings (qpdf repaired a damaged file)
  const call=args=>{lines=[];let code;try{code=q.callMain(args)}catch(e){if(typeof e?.status!=='number')throw e;code=e.status}if(code!==0&&code!==3)throw new Error('A file is password protected or damaged.')};
  const count=path=>{call(['--show-npages',path]);const n=Number(lines[lines.length-1]);if(!(n>0))throw new Error('A file has no readable pages.');return n};
  q.FS.mkdir('/in');for(let i=0;i<files.length;i++)q.FS.writeFile(`/in/${i}.pdf`,new Uint8Array(await files[i].arrayBuffer()),{canOwn:true});
  const args=['--empty','--stream-data=preserve','--pages'],turns={};let total=0;
  files.forEach((_,i)=>{const path=`/in/${i}.pdf`,n=count(path);args.push(path,'1-z');
    if(rot[i])(turns[rot[i]%360]||(turns[rot[i]%360]=[])).push(`${total+1}-${total+n}`);
    total+=n;postMessage({pct:(i+1)/files.length*40})});
  args.push('--',...Object.entries(turns).filter(([a])=>a!=='0').map(([a,r])=>`--rotate=+${a}:${r.join(',')}`),'/out.pdf');
  call(args);postMessage({pct:85});
  if(count('/out.pdf')!==total)throw new Error('The merged file failed the page check.');
  const bytes=q.FS.readFile('/out.pdf');postMessage({out:bytes},[bytes.buffer]);
}catch(e){postMessage({error:String(e?.message||e)})}};
