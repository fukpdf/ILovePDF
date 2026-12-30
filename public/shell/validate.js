// Shared file check for every tool: extension, then signature. Returns '' when the file may be opened.
// Deeper structure and password checks belong to the engine that parses the file.
const SIG={pdf:'%PDF-',docx:'PK',xlsx:'PK',pptx:'PK',jpg:'\xFF\xD8',jpeg:'\xFF\xD8',png:'\x89PNG',webp:'RIFF'};
const OLE='\xD0\xCF\x11\xE0';// container of password protected and pre-2007 Office files
export async function problem(f){
  if(!f.size)return `${f.name} is empty.`;
  const ext=f.name.split('.').pop().toLowerCase(),sig=SIG[ext];if(!sig)return '';
  const head=String.fromCharCode(...new Uint8Array(await f.slice(0,1024).arrayBuffer()));
  if(ext==='pdf'?head.includes(sig):head.startsWith(sig))return '';
  if(/^(docx|xlsx|pptx)$/.test(ext)&&head.startsWith(OLE))return `${f.name} is password protected or in the old Office format. Save it as .${ext} without a password.`;
  return `${f.name} is damaged or is not a real .${ext} file.`;
}
