// One header and footer for every shell page. Run: node scripts/build-shell-pages.cjs
const fs=require('fs'),vm=require('vm');
const box={window:{},document:{},console};vm.createContext(box);
vm.runInContext(fs.readFileSync('public/js/tools-config.js','utf8')+';this.T=TOOLS;this.S=window.SLUG_MAP',box);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const href=t=>t.url||'/'+(Object.keys(box.S).find(k=>box.S[k].id===t.id)||'');
const list=Object.values(box.T).filter(t=>t.working!==false&&href(t)!=='/');
list.sort((a,b)=>(a.category==='Advanced Tools')-(b.category==='Advanced Tools'));const cats=[...new Set(list.map(t=>t.category))],colors=['#e0342f','#2f6fd6','#1f8a5b','#c97a10','#7a4fc4','#0f8792','#b83b7a'];
const header='<header class="top"><div class="wrap"><a class="logo" href="/home-v2" data-shell>I<b>Love</b>PDF</a><nav><a href="/merge-pdf">Merge PDF</a><a href="/compress-pdf">Compress PDF</a><a href="/home-v2" data-shell>All tools</a></nav></div></header>';
const footer='<footer><div class="wrap"><span>© ILovePDF</span><a href="/privacy-v2" data-shell>Privacy</a><a href="/terms">Terms</a><a href="/about">About</a><a href="/blog">Blog</a></div></footer>';
const page=(title,main)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/shell/site.css"><script src="/shell/shell.js" defer></script></head><body>${header}${main}${footer}</body></html>`;
fs.writeFileSync('public/home-v2.html',page('ILovePDF – PDF tools',`<main data-shell class="wrap"><h1>Every PDF tool you need, in one place</h1><p class="sub">Merge, split, compress and convert your files. Pick a tool to start.</p><input id="q" type="search" placeholder="Search tools, e.g. Word to PDF" aria-label="Search tools"><div class="chips">${['All',...cats].map((c,i)=>`<button data-c="${esc(c)}" aria-pressed="${!i}">${esc(c)}</button>`).join('')}</div><div class="grid">${list.map(t=>`<a class="tool" href="${href(t)}" data-c="${esc(t.category)}" style="--c:${colors[cats.indexOf(t.category)%7]}"><i></i><h2>${esc(t.name)}</h2><p>${esc(t.description)}</p></a>`).join('')}</div></main>`));
const src=fs.readFileSync('public/privacy.html','utf8'),i=src.indexOf('<h1'),j=src.search(/<footer/),m=i>0&&j>i?[0,src.slice(i,j).replace(/<script[\s\S]*?<\/script>/g,'')]:null;
if(m)fs.writeFileSync('public/privacy-v2.html',page('Privacy – ILovePDF',`<main data-shell class="wrap prose">${m[1]}</main>`));
console.log(list.length,'tools',cats.join(' | '),'privacy:',!!m);
