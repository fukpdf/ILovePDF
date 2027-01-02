// Swaps only <main> between shell pages, so header and footer never reload.
function filter(){const q=(document.getElementById('q')?.value||'').toLowerCase(),c=document.querySelector('[aria-pressed=true]')?.dataset.c;
  document.querySelectorAll('.tool').forEach(t=>t.hidden=!(t.textContent.toLowerCase().includes(q)&&(!c||c==='All'||t.dataset.c===c)));}
addEventListener('input',e=>e.target.id==='q'&&filter());
async function show(url){try{const r=await fetch(url);if(!r.ok)throw 0;const d=new DOMParser().parseFromString(await r.text(),'text/html'),m=d.querySelector('main[data-shell]');if(!m)throw 0;
  cleanup?.();cleanup=null;document.querySelector('main').replaceWith(m);pick();boot();document.title=d.title;scrollTo(0,0);}catch{location.assign(url)}}
addEventListener('click',e=>{const b=e.target.closest('[data-c][aria-pressed]');
  if(b){document.querySelectorAll('[aria-pressed]').forEach(x=>x.setAttribute('aria-pressed',x===b));return filter();}
  const a=e.target.closest('a[data-shell]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();history.pushState(0,'',a.href);show(a.href);});
addEventListener('popstate',()=>show(location.href));
let cleanup;
async function boot(){const m=document.querySelector('main[data-tool]');if(!m)return;const t=await import('/shell/'+({redact:'redact','numbers-to-words':'calc','currency-converter':'calc','qr-code-generator':'codes','barcode-generator':'codes'}[m.dataset.tool]||'tool')+'.js');if(m.isConnected)cleanup=t.mount(m);}
boot();
// Google retired its embeddable widget, so this opens Google Translate for text pages only when asked.
addEventListener('click',e=>{if(!e.target.closest('[data-translate]'))return;e.preventDefault();
  if(document.querySelector('main[data-tool]'))return alert('To translate a tool page, use your browser menu and choose Translate.');
  const lang=(navigator.language||'').startsWith('en')?'ur':navigator.language.split('-')[0]||'ur';
  open('https://translate.google.com/translate?sl=en&tl='+lang+'&u='+encodeURIComponent('https://ilovepdf.cyou'+location.pathname),'_blank','noopener');});
// Header links preselect a category (?c=) or jump to search (?find=1).
function pick(){const p=new URLSearchParams(location.search),c=p.get('c');
  if(c)document.querySelector(`.chips [data-c="${c}"]`)?.click();if(p.get('find'))document.querySelector('header.top button.find')?.click();}
pick();
