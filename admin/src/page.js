export default String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin</title>
<style nonce="NONCE">
*{box-sizing:border-box}body{margin:0;background:#0f172a;color:#e2e8f0;font:15px/1.5 system-ui,sans-serif}main{max-width:900px;margin:auto;padding:16px}
nav{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}button,input,select,textarea{font:inherit;min-height:44px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;padding:8px 12px}
input:not([type=checkbox]),textarea{width:100%}input[type=checkbox]{width:22px;min-height:22px;vertical-align:middle}button{cursor:pointer}button.go,nav [aria-current=true]{background:#c2540a;border-color:#c2540a;color:#fff;font-weight:700}
progress{width:100%;accent-color:#c2540a}.card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:14px;margin-bottom:12px;overflow-wrap:anywhere}.card input,.card textarea,.card select{background:#0f172a}label{display:block;margin-bottom:10px}small{color:#94a3b8}#msg{position:sticky;bottom:8px;background:#c2540a;color:#fff;border-radius:8px;padding:0 12px}
body{background:#0b1120}main{max-width:none;padding:0}h1{margin:0;padding:12px 16px;font-size:18px;border-bottom:1px solid #334155;border-top:3px solid #f38020}#app{padding:16px}
#app.shell{display:grid;grid-template-columns:220px minmax(0,1fr);padding:0;min-height:calc(100vh - 60px)}.side{display:flex;flex-direction:column;flex-wrap:nowrap;margin:0;padding:12px;gap:4px;border-right:1px solid #334155;background:#0f172a}
.side button{text-align:left;border-color:transparent;background:none;white-space:nowrap}.side [aria-current=true]{background:#1e293b;border-color:transparent;box-shadow:inset 3px 0 #f38020}
.content{padding:20px;max-width:1100px;width:100%}.content h2{margin:0 0 16px;font-size:22px}.kpis,.two{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:12px}.two{grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}.kpis .card,.two .card{margin:0}
.kpis b{display:block;font-size:28px}table{width:100%;border-collapse:collapse;margin-top:8px}td{padding:6px 0;border-top:1px solid #334155}td+td{text-align:right;padding-left:8px}svg{display:block;width:100%;height:160px;margin-top:8px}rect{fill:#f38020}
@media(max-width:700px){#app.shell{display:block}.side{flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid #334155}.side [aria-current=true]{box-shadow:inset 0 -3px #f38020}.content{padding:14px}.kpis{grid-template-columns:1fr 1fr}}
</style></head><body><main><h1>ILovePDF Admin</h1><div id="app"></div><div id="msg" role="status"></div></main>
<script nonce="NONCE">
const app=document.getElementById('app'),msg=t=>{document.getElementById('msg').textContent=t};
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
async function api(path,method='GET',body){const r=await fetch('/api/admin/'+path,{method,body:body&&JSON.stringify(body),headers:{'content-type':'application/json'}}),d=await r.json();if(r.status===401&&path!=='login'){login();throw Error('')}if(!r.ok)throw Error(d.error);return d}
const run=f=>async()=>{msg('');try{await f()}catch(e){msg(e.message)}};
function field(label,value,type='text'){const i=el(type==='area'?'textarea':'input');if(type!=='area')i.type=type;if(type==='checkbox')i.checked=value;else i.value=value;return[el('label',{},label+' ',i),i]}
function login(){app.className='';const[u,n]=field('Name (leave empty for owner)',''),[a,p]=field('Password','','password'),[b,c]=field('Authenticator code or recovery code','');
app.replaceChildren(el('div',{className:'card'},u,a,b,el('button',{className:'go',textContent:'Sign in',onclick:run(async()=>{await api('login','POST',{name:n.value.trim(),password:p.value,code:c.value});await load()})})))}
let S,X,view='Overview',editing={path:'/'};
async function load(){[S,X]=await Promise.all([api('state'),api('security')]);draw()}
const put=async(key,value)=>{await api('settings','PUT',{key,value});await load();msg('Saved. Visitors see it within about a minute.')};
function download(name,content){const a=el('a',{href:URL.createObjectURL(new Blob([content])),download:name});a.click()}
const csv=rows=>rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return'"'+s.replaceAll('"','""')+'"'}).join(',')).join('\n');
const table=(title,rows)=>el('div',{className:'card'},el('b',{textContent:title}),rows.length?el('table',{},...rows.map(([k,v])=>el('tr',{},el('td',{textContent:k}),el('td',{textContent:v})))):el('div',{textContent:'No data yet'}));
function chart(days){const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),by=Object.fromEntries(days.map(d=>[d.day,d.n])),max=Math.max(1,...days.map(d=>d.n));
svg.setAttribute('viewBox','0 0 300 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('role','img');svg.setAttribute('aria-label','Views per day, last 30 days');
for(let i=0;i<30;i++){const day=new Date(Date.now()-(29-i)*864e5).toISOString().slice(0,10),n=by[day]||0,r=document.createElementNS(NS,'rect'),h=n?Math.max(2,n/max*96):1,tip=document.createElementNS(NS,'title');tip.textContent=day+': '+n;
for(const[k,v]of Object.entries({x:i*10+1,y:100-h,width:8,height:h}))r.setAttribute(k,v);r.append(tip);svg.append(r)}return svg}
const views={
Security(){const [a,code]=field('Fresh authenticator code (needed for changes below)',''),out=el('div'),when=t=>new Date(t*1000).toLocaleString();
const sessions=X.sessions.map(s=>el('div',{className:'card'},el('b',{textContent:s.user+(s.current?' (this device)':'')}),el('div',{textContent:s.country+' · last seen '+when(s.seen)}),el('small',{textContent:s.device||''}),el('br'),...(s.current?[]:[el('button',{textContent:'Revoke',onclick:run(async()=>{await api('session','DELETE',{id:s.id});await load()})})])));
const rec=el('div',{className:'card'},el('b',{textContent:'Recovery codes left: '+X.recoveryLeft}),el('br'),el('button',{textContent:'Make new recovery codes',onclick:run(async()=>{const r=await api('recovery','POST',{code:code.value});out.replaceChildren(el('div',{className:'card'},el('b',{textContent:'Save these now. They are shown only once.'}),el('pre',{textContent:r.codes.join('\n')})))})}));
const list=[el('div',{className:'card'},a),out,rec,el('b',{textContent:'Active sessions'}),...sessions];
if(X.me.role==='super'){const[b,name]=field('New admin name',''),[c,pw]=field('Temporary password (12+ characters)','','password'),role=el('select',{},...['editor','viewer','super'].map(v=>el('option',{textContent:v})));
list.push(el('b',{textContent:'Admins'}),...X.admins.map(u=>el('div',{className:'card'},u.name+' · '+u.role+' ',el('button',{textContent:'Remove',onclick:run(async()=>{if(!confirm('Remove '+u.name+'?'))return;await api('user','DELETE',{name:u.name,code:code.value});await load()})}))),
el('div',{className:'card'},b,c,el('label',{},'Role ',role),el('button',{className:'go',textContent:'Add admin',onclick:run(async()=>{const r=await api('user','POST',{name:name.value,password:pw.value,role:role.value,code:code.value});X=await api('security');out.replaceChildren(el('div',{className:'card'},el('b',{textContent:'Authenticator key for '+r.name+' (shown once)'}),el('pre',{textContent:r.secret})));name.value=pw.value=''})})))}
return list},
Overview(){const t=S.stats.totals,done=(t.ok||0)+(t.error||0),kpi=(k,v)=>el('div',{className:'card'},el('small',{textContent:k}),el('b',{textContent:v}));
return[el('div',{className:'kpis'},kpi('Page views (30 days)',t.view||0),kpi('Finished jobs',t.ok||0),kpi('Error rate',done?((t.error||0)*100/done).toFixed(1)+'%':'-'),kpi('Announcement',S.announcement.show?'On':'Off'),kpi('Ad slots on',Object.values(S.ads.slots).filter(s=>s.on).length+' / 4')),
el('div',{className:'card'},el('b',{textContent:'Traffic, last 30 days'}),chart(S.stats.days)),
el('div',{className:'two'},table('Top pages',S.stats.topTools.map(r=>[r.tool,r.n])),table('Top countries',S.stats.countries.map(r=>[r.country,r.n]))),
table('Latest events',S.audit.slice(0,6).map(a=>[a.action,a.at]))]},
Content(){const names=['path','title','description','canonical','ogTitle','ogDescription','ogImage','heading','body'],f=names.map(n=>field(n==='body'?'Guide / FAQ text':n,editing[n]||'',n==='body'?'area':'text'));f.forEach((x,i)=>x[1].oninput=()=>{editing[names[i]]=x[1].value});
const fill=p=>{editing={...JSON.parse(p.draft),path:p.path};draw()};
const send=publish=>run(async()=>{if(publish&&!confirm('Publish to the live site?'))return;const v=Object.fromEntries(names.map((n,i)=>[n,f[i][1].value]));const r=await api('page','PUT',{path:v.path,value:v,publish});await load();msg(publish?'Published. Cache: '+r.cache:'Draft saved.')});
return[...S.pages.map(p=>el('div',{className:'card'},el('b',{textContent:p.path+(p.live?' (published)':' (draft)')}),' ',el('button',{textContent:'Edit',onclick:()=>fill(p)}),' ',el('button',{textContent:'Delete',onclick:run(async()=>{if(!confirm('Delete '+p.path+'? This cannot be undone.'))return;await api('page','DELETE',{path:p.path});editing={path:'/'};await load()})}))),
el('div',{className:'card'},...f.map(x=>x[0]),el('button',{textContent:'Save draft',onclick:send(false)}),' ',el('button',{className:'go',textContent:'Publish page',onclick:send(true)}))]},
Ads(){const a=S.ads,[pl,client]=field('AdSense publisher ID',a.client),[hl,home]=field('Homepage only',a.homeOnly,'checkbox');
const rows=['header','sidebar','tool','footer'].map(k=>{const s=a.slots[k]||{},[x,on]=field(k+' on',s.on,'checkbox'),[y,slot]=field(k+' slot ID',s.slot||'');return{k,on,slot,box:el('div',{},x,y)}});
return[el('div',{className:'card'},pl,hl,...rows.map(r=>r.box),el('button',{className:'go',textContent:'Save ads',onclick:run(async()=>{if(!confirm('Change live ads?'))return;await put('ads',{client:client.value,homeOnly:home.checked,slots:Object.fromEntries(rows.map(r=>[r.k,{on:r.on.checked,slot:r.slot.value}]))})})}))]},
Backup(){const file=el('input',{type:'file',accept:'.json'});
return[el('div',{className:'card'},el('button',{textContent:'Download backup',onclick:()=>download('admin-backup.json',JSON.stringify({settings:{announcement:S.announcement,flags:S.flags,ads:S.ads},pages:S.pages},null,1))})),
el('div',{className:'card'},file,el('button',{textContent:'Restore backup',onclick:run(async()=>{if(!file.files[0])throw Error('Choose a file');const data=JSON.parse(await file.files[0].text());if(!confirm('Overwrite settings and pages with this backup?'))return;await api('import','POST',data);await load();msg('Restored.')})})),
el('div',{className:'card'},el('button',{textContent:'Sign out everywhere',onclick:run(async()=>{if(!confirm('End all sessions?'))return;await api('logout-all','POST',{});login()})}))]},
Announcement(){const a=S.announcement,f=[field('Show on homepage',a.show,'checkbox'),field('Title',a.title),field('Message',a.text,'area'),field('Link',a.link),field('Button name',a.action)];
return[el('div',{className:'card'},...f.map(x=>x[0]),el('button',{className:'go',textContent:'Publish',onclick:run(async()=>{const[show,title,text,link,action]=f.map(x=>x[1]);if(!confirm('Publish this change to the live site?'))return;await put('announcement',{show:show.checked,title:title.value,text:text.value,link:link.value,action:action.value})})}))]},
Tools(){const rows=S.tools.map(([id,name])=>{const f=S.flags[id]||{},[a,off]=field('Turn off',f.off,'checkbox'),[b,note]=field('Banner note',f.note||'');return{id,off,note,box:el('div',{className:'card'},el('b',{textContent:name}),a,b)}});
return[...rows.map(r=>r.box),el('button',{className:'go',textContent:'Save tool switches',onclick:run(async()=>{const n=rows.filter(r=>r.off.checked).length;if(!confirm(n+' tool(s) will be OFF. Save?'))return;await put('flags',Object.fromEntries(rows.map(r=>[r.id,{off:r.off.checked,note:r.note.value}])))})})]},
Inbox(){const pick=el('select',{},...['all','open','investigating','resolved'].map(v=>el('option',{textContent:v}))),list=el('div');
const shown=()=>S.feedback.filter(f=>pick.value==='all'||f.status===pick.value);
const fill=()=>list.replaceChildren(...shown().map(f=>{const s=el('select',{},...['open','investigating','resolved'].map(v=>el('option',{textContent:v,selected:v===f.status})));s.onchange=run(async()=>{await api('feedback','PATCH',{id:f.id,status:s.value});await load()});return el('div',{className:'card'},el('small',{textContent:'#'+f.id+' · '+f.kind+' · '+(f.tool||'-')+' · '+f.created}),el('p',{textContent:f.message}),el('small',{textContent:f.contact||''}),s)}),...(shown().length?[]:[el('p',{textContent:'No reports.'})]));
pick.onchange=fill;fill();const K=['id','created','kind','tool','status','message','contact'];
return[el('nav',{},pick,el('button',{textContent:'Export CSV',onclick:()=>download('reports.csv',csv([K,...shown().map(f=>K.map(k=>f[k]))]))}),el('button',{textContent:'Export JSON',onclick:()=>download('reports.json',JSON.stringify(shown(),null,1))})),list]},
Audit(){return S.audit.map(a=>el('div',{className:'card'},el('b',{textContent:a.action}),el('small',{textContent:' · '+a.actor+' · '+a.at+' UTC'}),el('div',{textContent:a.before==='null'?'':'Before: '+a.before}),el('div',{textContent:a.after==='null'?'':'After: '+a.after})))}};
function draw(){app.className='shell';const nav=el('nav',{className:'side'},...Object.keys(views).filter(v=>X.me.role==='super'||!['Ads','Backup','Audit'].includes(v)).map(v=>{const b=el('button',{textContent:v,onclick:()=>{view=v;msg('');draw()}});b.setAttribute('aria-current',v===view);return b}),el('button',{textContent:'Sign out',onclick:run(async()=>{await api('logout','POST',{});login()})}));
app.replaceChildren(nav,el('div',{className:'content'},el('h2',{textContent:view}),...views[view]()));nav.querySelector('[aria-current=true]').scrollIntoView({block:'nearest',inline:'nearest'})}
load().catch(e=>msg(e.message));
</script></body></html>`;
