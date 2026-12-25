// Swaps only <main> between shell pages, so header and footer never reload.
function filter(){const q=(document.getElementById('q')?.value||'').toLowerCase(),c=document.querySelector('[aria-pressed=true]')?.dataset.c;
  document.querySelectorAll('.tool').forEach(t=>t.hidden=!(t.textContent.toLowerCase().includes(q)&&(!c||c==='All'||t.dataset.c===c)));}
addEventListener('input',e=>e.target.id==='q'&&filter());
async function show(url){try{const r=await fetch(url);if(!r.ok)throw 0;const d=new DOMParser().parseFromString(await r.text(),'text/html'),m=d.querySelector('main[data-shell]');if(!m)throw 0;
  cleanup?.();cleanup=null;document.querySelector('main').replaceWith(m);boot();document.title=d.title;scrollTo(0,0);}catch{location.assign(url)}}
addEventListener('click',e=>{const b=e.target.closest('[data-c][aria-pressed]');
  if(b){document.querySelectorAll('[aria-pressed]').forEach(x=>x.setAttribute('aria-pressed',x===b));return filter();}
  const a=e.target.closest('a[data-shell]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();history.pushState(0,'',a.href);show(a.href);});
addEventListener('popstate',()=>show(location.href));
let cleanup;
async function boot(){const m=document.querySelector('main[data-tool]');if(!m)return;const t=await import('/shell/'+({redact:'redact','numbers-to-words':'calc','currency-converter':'calc'}[m.dataset.tool]||'tool')+'.js');if(m.isConnected)cleanup=t.mount(m);}
boot();
