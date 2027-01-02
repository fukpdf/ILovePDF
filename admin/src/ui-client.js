export default String.raw`
const app=document.getElementById('app');let toast;
const msg=t=>{const m=document.getElementById('msg');m.textContent=t;clearTimeout(toast);if(t)toast=setTimeout(()=>m.textContent='',12000)};
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids.filter(k=>k!==null&&k!==false&&k!==undefined));return e};
const card=(title,...k)=>el('div',{className:'card'},title?el('h2',{textContent:title}):null,...k);
const para=t=>el('p',{className:'muted',textContent:t});
let ME,S,PREF={},menuOpen=false;
const signOutAccess=()=>{location.href='/cdn-cgi/access/logout'};
function confirmIdentity(){return new Promise(done=>{if(ME&&ME.access){const d=el('dialog',{},el('h2',{textContent:'Sign in again'}),para('Sensitive changes need a sign-in from the last 10 minutes. Sign out, sign in with Cloudflare, then repeat the change.'),el('div',{className:'row'},el('button',{className:'go',textContent:'Sign out now',onclick:signOutAccess}),el('button',{textContent:'Cancel',onclick:()=>{d.remove();done(false)}})));document.body.append(d);d.showModal();return}
const[a,p]=field('Your password','','password'),[b,c]=field('New 6-digit authenticator code','');c.inputMode='numeric';const err=el('p',{className:'bad'});
const d=el('dialog',{},el('h2',{textContent:'Confirm it is you'}),para('Needed for sensitive changes. Valid for 5 minutes.'),a,b,err,el('div',{className:'row'},
el('button',{className:'go',textContent:'Confirm',onclick:async()=>{try{await api('stepup','POST',{password:p.value,code:c.value});d.remove();done(true)}catch(e){err.textContent=e.message}}}),
el('button',{textContent:'Cancel',onclick:()=>{d.remove();done(false)}})));document.body.append(d);d.showModal()})}
async function api(path,method='GET',body){const r=await fetch('/admin/api/'+path,{method,body:body&&JSON.stringify(body),headers:{'content-type':'application/json'}}),d=await r.json();
if(r.ok)return d;if(d.stepup){if(await confirmIdentity())return api(path,method,body);throw Error('Cancelled')}
if(r.status===401&&ME&&d.error==='Sign in'){ME=null;signIn();}throw Error(d.error)}
const run=f=>async e=>{const b=e&&e.currentTarget;msg('');if(b&&b.tagName==='BUTTON')b.disabled=true;try{await f()}catch(x){msg(x.message)}finally{if(b)b.disabled=false}};
function field(label,value,type='text'){const i=el(type==='area'?'textarea':'input');if(type!=='area')i.type=type;if(type==='checkbox')i.checked=value;else i.value=value;const l=el('label',{},label+' ',i);
if(type==='password')return[el('div',{},l,el('button',{type:'button',textContent:'Show password',onclick:e=>{const s=i.type==='password';i.type=s?'text':'password';e.target.textContent=s?'Hide password':'Show password'}})),i];return[l,i]}
const browserName=ua=>{const pick=list=>(list.find(([k])=>(ua||'').includes(k))||[])[1];const b=pick([['Edg','Edge'],['OPR','Opera'],['Firefox','Firefox'],['Chrome','Chrome'],['Safari','Safari']]),o=pick([['Android','Android'],['iPhone','iPhone'],['iPad','iPad'],['Windows','Windows'],['Mac OS','Mac'],['Linux','Linux']]);return el('span',{title:ua||'',textContent:(b||'Unknown browser')+(o?' on '+o:'')})};
const select=(options,value)=>el('select',{},...options.map(([v,t])=>el('option',{value:v,textContent:t,selected:v===value})));
const when=t=>{if(!t)return'Never';const d=new Date(typeof t==='number'?t*1000:t.replace(' ','T')+'Z');try{return new Intl.DateTimeFormat('en-GB',{dateStyle:PREF.dateFormat||'medium',timeStyle:'short',timeZone:PREF.timezone}).format(d)}catch{return d.toISOString()}};
function theme(t){const dark=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light'}
const savedTheme=()=>{try{return localStorage.getItem('theme')}catch{return null}};

/* Sign-in screens */
const HELLO={'Admin sign in':['Welcome back','Sign in to manage your website.'],'Create the first Super Admin':['Hello, friend','Set up the first account for your website.']};
const authBox=(title,...k)=>{const[h,p]=HELLO[title]||['Stay secure','One more step protects your account.'];const orb=n=>el('span',{className:'orb '+n});
app.replaceChildren(el('div',{className:'stage'},el('div',{className:'liquid'+(title==='Admin sign in'?'':' alt')},el('div',{className:'wave'}),orb('o1'),orb('o2'),orb('o3'),el('div',{className:'hello'},el('strong',{textContent:'ILovePDF'}),el('h2',{textContent:h}),el('p',{textContent:p})),el('div',{className:'pane'},el('h1',{textContent:title}),...k))))};
const submit=(label,f)=>el('button',{className:'go',textContent:label,type:'submit'});
const form=(label,f,...k)=>el('form',{onsubmit:e=>{e.preventDefault();run(f)()}},...k,submit(label));
async function begin(){const s=await api('status');theme(savedTheme()||s.theme);if(s.setup)return setup();if(s.access){try{return await route()}catch(e){return authBox('Cloudflare sign-in',para(e.message),el('button',{className:'go',textContent:'Sign in again',onclick:signOutAccess}))}}try{ME=await api('me')}catch{return signIn()}await route()}
async function route(){ME=await api('me');const st=ME.stage;if(st==='mfa')return mfa();if(st==='enroll')return enroll();if(st==='password')return newPassword();if(st==='ack'){await api('logout','POST',{});ME=null;return signIn()}
PREF=await api('preferences');theme(savedTheme()||PREF.theme);S=await api('state');draw()}
function setup(){const[a,t]=field('Setup key (from your server secrets)','','password'),[b,n]=field('Username',''),[c,m]=field('Email','','email'),[d,p]=field('Password (12+ characters)','','password');
authBox('Create the first Super Admin',para('This screen works only once.'),form('Create account',async()=>{await api('bootstrap','POST',{token:t.value,name:n.value,email:m.value,password:p.value});await route()},a,b,c,d))}
function signIn(){const[a,u]=field('Username or email',''),[b,p]=field('Password','','password');u.autocomplete='username';p.autocomplete='current-password';
authBox('Admin sign in',form('Continue',async()=>{await api('login','POST',{login:u.value,password:p.value});await route()},a,b))}
const startOver=()=>el('button',{type:'button',textContent:'Start over',onclick:run(async()=>{await api('logout','POST',{});ME=null;signIn()})});
const passkeyOk=()=>!!(window.PublicKeyCredential&&PublicKeyCredential.parseCreationOptionsFromJSON);
async function passkeyCeremony(kind,options){const o=kind==='create'?PublicKeyCredential.parseCreationOptionsFromJSON(options):PublicKeyCredential.parseRequestOptionsFromJSON(options);
try{return(await navigator.credentials[kind]({publicKey:o})).toJSON()}catch(e){throw Error(e.name==='InvalidStateError'?'This passkey is already added.':'Passkey was cancelled or is not available.')}}
function mfa(){const[a,c]=field('Authenticator code or recovery code','');c.autocomplete='one-time-code';
authBox('Two-step verification',para('Open your authenticator app and type the code.'),form('Verify',async()=>{await api('mfa','POST',{code:c.value});await route()},a),ME.passkey&&passkeyOk()?el('p',{},el('button',{type:'button',textContent:'Use a passkey instead',onclick:run(async()=>{const response=await passkeyCeremony('get',await api('passkey-login/options','POST',{}));await api('passkey-login','POST',{response});await route()})})):null,el('p',{},startOver()))}
async function enroll(){const r=await api('mfa/start','POST',{}),[a,c]=field('6-digit code from the app','');c.inputMode='numeric';
authBox('Set up your authenticator',para('1. Open Google or Microsoft Authenticator. 2. Scan this code. 3. Type the 6-digit number.'),el('img',{src:r.qr,alt:'Authenticator QR code'}),el('details',{},el('summary',{textContent:'Cannot scan? Show setup key'}),el('pre',{textContent:r.key})),
form('Turn on two-step verification',async()=>{const v=await api('mfa/verify','POST',{code:c.value});codesScreen(v.codes,async()=>{await api('mfa/ack','POST',{});await route()})},a))}
function codesScreen(codes,done){const[a,k]=field('I have saved these codes somewhere safe',false,'checkbox');
authBox('Recovery codes',para('Shown only once. Each code works one time if you lose your phone.'),el('pre',{textContent:codes.join('\n')}),a,el('button',{className:'go',textContent:'Continue',onclick:run(async()=>{if(!k.checked)throw Error('Please tick the box first');await done()})}))}
function newPassword(){const[a,o]=field('Temporary password','','password'),[b,n]=field('New password (12+ characters)','','password');
authBox('Choose your own password',form('Save password',async()=>{await api('password','POST',{current:o.value,password:n.value});await route()},a,b))}

/* Dashboard */
const has=p=>!p||ME.perms.includes(p);
const load=async()=>{S=await api('state');await draw()};
const put=async(key,value)=>{await api('settings','PUT',{key,value});await load();msg('Saved. Visitors see it within about a minute.')};
function download(name,text){el('a',{href:URL.createObjectURL(new Blob([text])),download:name}).click()}
const csv=rows=>rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return'"'+s.replaceAll('"','""')+'"'}).join(',')).join('\n');
let editing={path:'/'};
const soon=(what,items,...extra)=>[card('Coming soon',para(what),el('ul',{},...items.map(t=>el('li',{textContent:t})))),...extra];
const table=(head,rows)=>rows.length?el('div',{className:'scroll'},el('table',{},el('tr',{},...head.map(h=>el('th',{textContent:h}))),...rows.map(r=>el('tr',{},...r.map(c=>el('td',{},c)))))):para('Nothing here yet.');
const eventRows=list=>table(['When','Who','Event','Target','Result'],list.map(e=>[when(e.ts),e.actor,e.type,e.target||'-',el('span',{className:e.result==='ok'?'ok':'bad',textContent:e.result})]));
const go=(h,t)=>el('a',{href:'#'+h,textContent:t});
const pages={
overview:['MAIN','Overview',null,async()=>{const s=await api('security'),actions=[];if(!ME.access&&s.recoveryLeft<4)actions.push('Only '+s.recoveryLeft+' recovery codes left. Make new ones.');if(s.sessions.filter(x=>x.name===ME.name).length>2)actions.push('You have several active sessions. Review them.');
const stat=(t,v,h)=>card(t,el('span',{className:'big',textContent:v}),h?go(h,'Open'):null);
return[card('Welcome, '+ME.name,para(ME.email+' · '+ME.role.replaceAll('_',' '))),el('div',{className:'grid'},...(ME.access?[stat('Sign-in','Cloudflare','security')]:[stat('Two-step verification',s.mfa?'On':'Off','security'),stat('Recovery codes left',s.recoveryLeft,'security'),stat('Active sessions',s.sessions.filter(x=>x.name===ME.name).length,'security')]),stat('System status','API responding')),
card('Pending security actions',actions.length?el('ul',{},...actions.map(t=>el('li',{textContent:t}))):para('Nothing pending.')),card('Recent activity',eventRows(s.events.slice(0,6))),
el('div',{className:'grid'},card('Website statistics',para('Not connected yet. No numbers are shown until real analytics is built.')))]}],
website:['WEBSITE','Website Management','website.view',()=>soon('A visual builder for your website.',['Homepage, header and footer editing','Preview and rollback'],card('Already available',el('p',{},go('content','Pages and SEO text'))))],
content:['WEBSITE','Pages and SEO text','website.view',()=>content.Content()],
site:['WEBSITE','Website Settings','website.publish',sitePage],
cards:['WEBSITE','Tool Names & Order','tools.configure',cardsPage],
docs:['WEBSITE','Legal Pages','website.edit',docsPage],
announcement:['WEBSITE','Announcement','website.publish',()=>content.Announcement()],
ads:['WEBSITE','Ads','ads.configure',()=>content.Ads()],
inbox:['WEBSITE','Inbox','inbox.view',async()=>{S=await api('state');return content.Inbox()}],
tools:['WEBSITE','PDF Tools','tools.view',()=>soon('Full control of each PDF tool.',['Names, icons, order and limits','Usage and error monitoring'],has('tools.configure')?card('Already available',el('p',{},go('switches','Turn tools on or off'))):null)],
switches:['WEBSITE','Tool switches','tools.configure',()=>content.Tools()],
ai:['AI','AI Control Center','ai.view',()=>soon('Connect AI services safely.',['Providers, API keys and models','Prompts, limits and costs'])],
users:['MANAGEMENT','Users & Permissions','users.view',usersPage],
security:['MANAGEMENT','Security Center',null,async()=>[await securityPage(),await securityOverview()].flat()],
policies:['MANAGEMENT','Security Policies','approvals.approve',policiesPage],
approvals:['MANAGEMENT','Approval Center','approvals.approve',approvalsPage],
analytics:['MANAGEMENT','Analytics','analytics.view',()=>soon('Traffic and tool reports from real sources.',['Visitors and countries','Tool usage and errors'])],
infrastructure:['SYSTEM','Infrastructure','settings.configure',()=>soon('Health of your Cloudflare and hosting services.',['Service status and deployments','Alerts and maintenance mode'])],
backup:['SYSTEM','Backup & Recovery','backup.view',()=>soon('Scheduled, verified backups.',['Automatic database backups','Restore testing'],card('Available now: manual content backup'),...content.Backup())],
activity:['SYSTEM','Activity Logs','audit.view',async()=>[integrityCard(),await activityPage()].flat()],
settings:['SYSTEM','Settings','settings.view',settingsPage]};
const soonIds=['website','tools','ai','analytics','infrastructure','backup'];

async function passkeyCard(){const{keys}=await api('passkeys'),[a,n]=field('Name for the new passkey','');
return card('Passkeys',para('Use your phone, computer or security key instead of the 6-digit code. Keep the authenticator app as a backup.'),
table(['Name','Added',''],keys.map(k=>[k.label,when(k.created),el('div',{className:'row'},el('button',{textContent:'Rename',onclick:run(async()=>{const label=prompt('New name',k.label);if(!label)return;await api('passkeys','PATCH',{id:k.id,label});await draw()})}),el('button',{className:'danger',textContent:'Remove',onclick:run(async()=>{if(!confirm('Remove the passkey '+k.label+'?'))return;await api('passkeys','DELETE',{id:k.id});await draw();msg('Passkey removed.')})}))])),
passkeyOk()?el('div',{},a,el('button',{className:'go',textContent:'Add passkey',onclick:run(async()=>{const response=await passkeyCeremony('create',await api('passkeys','POST',{}));await api('passkeys','POST',{response,label:n.value});await draw();msg('Passkey added.')})})):para('This browser does not support passkeys here.'))}
async function deviceCard(){const{devices}=await api('devices');
return card('Trusted devices',para('Devices that passed two-step verification. They are still asked for it every time.'),
table(['Device','Country','Last used',''],devices.map(d=>[browserName(d.label),d.country,when(d.last_seen),el('div',{className:'row'},d.current?el('span',{className:'badge',textContent:'This device'}):null,el('button',{className:'danger',textContent:'Remove',onclick:run(async()=>{if(!confirm('Remove this device and sign it out?'))return;const r=await api('devices','DELETE',{id:d.id});if(r.signedOut){ME=null;return signIn()}await draw()})}))])))}
async function sitePage(){const d=await api('site');let adv=false;try{adv=localStorage.getItem('adminAdvanced')==='1'}catch(e){}
const shown=d.fields.filter(f=>adv||!f.advanced),inputs={},groups={};
const localTime=v=>v?new Date(new Date(v)-new Date(v).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
for(const f of shown){const[x,i]=field(f.label,f.type==='datetime'?localTime(d.values[f.key]):d.values[f.key],f.type==='bool'?'checkbox':f.type==='datetime'?'datetime-local':f.type==='menu'?'area':'text');if(f.type==='menu'){i.rows=5;i.style.cssText='width:100%;box-sizing:border-box'}inputs[f.key]=i;(groups[f.group]=groups[f.group]||[]).push(el('div',{},x,el('small',{textContent:(f.live?'Shown on the website within about a minute.':'Saved only. Not shown on the website yet.')+(adv?' Key: '+f.key:'')})))}
const collect=()=>({...d.values,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.type==='checkbox'?i.checked:i.type==='datetime-local'&&i.value?new Date(i.value).toISOString():i.value]))});
let dirty=false;const mark=()=>{dirty=true};window.onbeforeunload=()=>dirty&&location.hash==='#site'?true:undefined;
const save=values=>run(async()=>{const v=values();if(v.maintenance&&!d.values.maintenance&&!confirm('Visitors will see the maintenance screen. Continue?'))return;await api('site','PUT',v);dirty=false;await draw();msg('Website settings saved.')});
const[sx,sq]=field('Search settings','');
const cards=Object.entries(groups).map(([g,items])=>card(g,...items));
sq.oninput=()=>{const t=sq.value.toLowerCase();cards.forEach(c=>{const all=c.querySelector('h2,h3').textContent.toLowerCase().includes(t);let any=all;[...c.children].slice(1).forEach(r=>{const ok=all||r.textContent.toLowerCase().includes(t);r.hidden=!ok;any=any||ok});c.hidden=!any})};
return[el('div',{className:'grid'},...Object.entries(d.summary).map(([k,v])=>card(k,el('span',{className:'big',textContent:String(v)})))),
el('button',{textContent:adv?'Switch to Simple Mode':'Switch to Advanced Mode',onclick:run(async()=>{try{localStorage.setItem('adminAdvanced',adv?'0':'1')}catch(e){}await draw()})}),
sx,el('div',{oninput:mark,onchange:mark},...cards),
el('button',{textContent:'Preview maintenance screen',onclick:()=>{const box=el('dialog',{},el('p',{textContent:inputs.maintenanceMessage.value||'We are doing maintenance. Please come back soon.'}),el('button',{textContent:'Close preview',onclick:()=>box.remove()}));document.body.append(box);box.showModal()}}),
el('button',{textContent:'Preview on website',onclick:()=>{try{localStorage.setItem('sitePreview',JSON.stringify(collect()));window.open('/?preview=1','_blank','noopener')}catch(e){msg('Preview is not available in this browser.')}}}),
el('button',{textContent:'Save as draft',onclick:run(async()=>{await api('site','PUT',{...collect(),draftOnly:true});dirty=false;await draw();msg('Draft saved. The website is unchanged.')})}),
d.draft?el('button',{textContent:'Load draft into the form',onclick:()=>{for(const[k,i]of Object.entries(inputs)){if(i.type==='checkbox')i.checked=d.draft[k];else i.value=i.type==='datetime-local'?localTime(d.draft[k]):d.draft[k]}dirty=true;msg('Draft loaded. Save to publish it.')}}):null,
el('button',{className:'go',textContent:'Save website settings',onclick:save(()=>collect())}),
card('Version history',table(['Time','By','Maintenance','Notice',''],d.versions.map(v=>[when(v.ts),v.actor,v.values.maintenance?'On':'Off',v.values.notice||'-',el('button',{textContent:'Restore',onclick:save(()=>v.values)})])))]}
async function cardsPage(){S=await api('state');
const rows=S.tools.map(([id,name,url])=>{const c=S.cards[url]||{},[a,n]=field('Name on homepage',c.name||''),[b,t]=field('Short description',c.text||''),[d,p]=field('Position (1 = first, empty = normal)',c.position||'','number'),[e,h]=field('Hide from homepage',c.hidden,'checkbox'),[g,star]=field('Featured (star badge)',c.featured,'checkbox');
const cat=el('select',{ariaLabel:'Category'},...['','Organize PDFs','Compress & Optimize','Convert From PDF','Convert To PDF','Edit & Annotate','Security','Image Tools','Advanced Tools'].map(v=>el('option',{value:v,textContent:v||'Original category',selected:v===(c.category||'')})));
return{url,name,n,t,p,h,star,cat,box:el('details',{className:'card'},el('summary',{textContent:name+(S.cards[url]?' (changed)':'')}),a,b,d,e,g,el('label',{},'Category ',cat))}});
const order=[...rows].sort((a,b)=>(+a.p.value||1000)-(+b.p.value||1000)),list=el('div');list.append(...order.map(r=>r.box));let dragged;
for(const r of rows){r.box.draggable=true;r.box.ondragstart=()=>{dragged=r.box};r.box.ondragover=e=>e.preventDefault();
r.box.ondrop=e=>{e.preventDefault();if(!dragged||dragged===r.box)return;const now=[...list.children];list.insertBefore(dragged,now.indexOf(dragged)<now.indexOf(r.box)?r.box.nextSibling:r.box);[...list.children].forEach((box,n)=>{rows.find(x=>x.box===box).p.value=n+1});msg('Order changed. Save to apply.')}}
const[x,q]=field('Search tools','');q.oninput=()=>rows.forEach(r=>r.box.hidden=!r.name.toLowerCase().includes(q.value.toLowerCase()));
return[para('Drag a tool to reorder (mouse), or type a position. Changes only the homepage. Empty fields keep the original.'),x,list,
el('button',{className:'go',textContent:'Save tool cards',onclick:run(async()=>{await api('settings','PUT',{key:'cards',value:Object.fromEntries(rows.map(r=>[r.url,{name:r.n.value,text:r.t.value,position:+r.p.value,hidden:r.h.checked,featured:r.star.checked,category:r.cat.value}]))});await draw();msg('Tool cards saved.')})})]}
// Same small format as the website: ## heading, - list item, [label](link), blank line between paragraphs.
function docNodes(text){const inline=(tag,line)=>{const n=el(tag),parts=line.split(/\[([^\]]+)\]\(((?:\/(?!\/)|https:\/\/|mailto:)[^)\s]*)\)/);
for(let i=0;i<parts.length;i+=3){n.append(parts[i]);if(parts[i+1])n.append(el('a',{href:parts[i+2],target:'_blank',rel:'noopener',textContent:parts[i+1]}))}return n};
return text.split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean).map(b=>b.startsWith('## ')?inline('h2',b.slice(3)):b.startsWith('- ')?el('ul',{},...b.split('\n').map(l=>inline('li',l.replace(/^- /,'')))):inline('p',b))}
async function docsPage(){const d=await api('docs');
return[para('Publishing replaces the whole text of that page. Copy the current text first. Use ## for headings, - for lists and [label](/page) for links.'),
(()=>{const[x,slug]=field('New page address (small letters, numbers, dashes)','');return el('div',{className:'card'},x,el('button',{textContent:'Create page',onclick:run(async()=>{const s=slug.value.trim();if(!/^[a-z0-9-]{1,40}$/.test(s))throw Error('Use small letters, numbers and dashes only.');await api('docs','PUT',{path:'/page?p='+s,action:'draft',title:s,body:'Write your text here.'});await draw();msg('Draft page created.')})}))})(),
...[...new Set([...d.pages,...Object.keys(d.drafts),...Object.keys(d.published)])].filter(path=>path.startsWith('/')).map(path=>{const cur=d.drafts[path]||d.published[path]||{title:'',body:''},[a,title]=field('Page title',cur.title),body=el('textarea',{value:cur.body,rows:12,style:'width:100%;box-sizing:border-box',ariaLabel:'Page text'}),preview=el('div');
const send=(action,done)=>run(async()=>{if(action!=='draft'&&!confirm(action==='publish'?'Publish to the website?':'Show the original page again?'))return;await api('docs','PUT',{path,action,title:title.value,body:body.value});await draw();msg(done)});
return el('details',{className:'card'},el('summary',{textContent:path+(d.published[path]?' (custom text live)':d.drafts[path]?' (draft)':' (original)')}),a,body,el('div',{className:'row'},
el('button',{textContent:'Preview',onclick:()=>preview.replaceChildren(el('h1',{textContent:title.value}),...docNodes(body.value))}),el('button',{textContent:'Save draft',onclick:send('draft','Draft saved.')}),
el('button',{className:'go',textContent:'Publish',onclick:send('publish','Page published.')}),d.published[path]?el('button',{className:'danger',textContent:'Use original',onclick:send('original','Original page restored.')}):null),preview,
...d.versions.filter(v=>v.path===path).map(v=>el('button',{textContent:'Load version: '+when(v.ts)+' by '+v.actor,onclick:()=>{title.value=v.data.title;body.value=v.data.body}})))})]}
const WIDGETS=[['welcome','Welcome'],['security','Security summary'],['actions','Pending security actions'],['activity','Recent activity'],['statistics','Website statistics']];
async function dashboard(blocks){const{layout}=await api('dashboard'),all=WIDGETS.map(w=>w[0]),hidden=new Set(layout?.hidden||[]),order=[...new Set([...(layout?.order||[]),...all])];
const save=()=>run(async()=>{await api('dashboard','PUT',{order,hidden:[...hidden]});await draw();msg('Dashboard layout saved.')})();
const rows=order.map((id,n)=>{const name=WIDGETS[all.indexOf(id)][1],box=el('input',{type:'checkbox',checked:!hidden.has(id),onchange:()=>{box.checked?hidden.delete(id):hidden.add(id);save()}});
return el('div',{className:'row'},el('label',{},box,' '+name),el('button',{textContent:'Move up',ariaLabel:'Move '+name+' up',disabled:n===0,onclick:()=>{order.splice(n-1,0,...order.splice(n,1));save()}}))});
return[el('details',{className:'card'},el('summary',{textContent:'Customize dashboard'}),...rows,el('button',{textContent:'Restore default',onclick:()=>{order.splice(0,order.length,...all);hidden.clear();save()}})),
...order.filter(id=>!hidden.has(id)).map(id=>blocks[all.indexOf(id)])]}
async function policiesPage(){const d=await api('policies'),boss=ME.role==='super_admin';
const inputs=Object.entries(d.rules).map(([k,[label,min,max,impact]])=>{const[x,i]=field(label+' ('+min+'-'+max+')',d.values[k],'number');return{k,i,x:el('div',{},x,el('small',{textContent:impact}))}});
const save=values=>run(async()=>{const v=values();const r=await api('policies','PUT',v);await draw();msg(r.pending?'Looser limits need approval. Request sent.':'Policy saved.')});
return[card('Security policies',para('Two-step verification is required for every account and cannot be turned off.'),...inputs.map(x=>x.x),boss?el('button',{className:'go',textContent:'Save policy',onclick:save(()=>Object.fromEntries(inputs.map(x=>[x.k,+x.i.value])))}):null),
card('Change history',table(['Time','By','Idle min','Session h','Attempts','Approval h',''],d.history.map(h=>[when(h.ts),h.actor,h.values.idleMinutes,h.values.lifetimeHours,h.values.loginAttempts,h.values.approvalHours,boss?el('button',{textContent:'Restore',onclick:save(()=>h.values)}):null])))]}
async function approvalsPage(){const d=await api('approvals'),out=el('div'),boss=ME.role==='super_admin';
const decide=(r,approve,reason)=>run(async()=>{if(approve&&!confirm('Approve and run: '+r.summary+'?'))return;const v=await api('approvals','POST',{id:r.id,approve,reason:reason.value});await draw();if(v.password)document.querySelector('.main').append(card('Temporary password for '+v.name+' (shown once)',el('pre',{textContent:v.password})));else msg(approve?'Approved and done.':'Request rejected.')});
const pending=d.requests.filter(r=>r.status==='pending'),done=d.requests.filter(r=>r.status!=='pending');
return[card('Two-person approval',para(d.on?'On. Changes to any Super Admin need a second Super Admin.':'Off. It needs at least two Super Admins (you have '+d.superAdmins+'). Three is safer, so one lost account does not block you.'),
boss?el('button',{className:d.on?'danger':'go',textContent:d.on?'Turn off':'Turn on',onclick:run(async()=>{const v=await api('approvals','PUT',{on:!d.on});await draw();if(v.pending)msg('Turning it off needs approval too. Request sent.')})}):null),out,
...pending.map(r=>{const[a,reason]=field('Reason (optional)','');return card(r.summary,para('Asked by '+r.requester+' · '+when(r.created)+' · expires '+when(r.expires)),el('pre',{textContent:Object.entries(r.payload).filter(([k])=>k!=='id').map(([k,v])=>k+': '+v).join('\n')}),
boss?el('div',{},a,el('div',{className:'row'},r.mine?el('span',{className:'badge',textContent:'Waiting for another Super Admin'}):el('button',{className:'go',textContent:'Approve',onclick:decide(r,true,reason)}),el('button',{className:'danger',textContent:r.mine?'Cancel request':'Reject',onclick:decide(r,false,reason)}))):null)}),
card('History',table(['Request','By','Result','Decided by','Reason'],done.map(r=>[r.summary,r.requester,r.status,r.decider||'-',r.reason||'-'])))]}
async function securityOverview(){const o=await api('overview');
return[o.totals?el('div',{className:'grid'},...Object.entries(o.totals).map(([k,v])=>card(k,el('span',{className:'big',textContent:String(v)})))):null,
card('Login history',table(['Time','Account','Event','Result'],o.logins.map(l=>[when(l.ts),l.actor==='-'?l.target||'-':l.actor,l.type.replace('login.','').replaceAll('_',' '),l.result])))].filter(Boolean)}
function integrityCard(){const out=el('p');return card('Log integrity',para('Checks that recorded entries have not been changed or removed.'),el('button',{textContent:'Verify log',onclick:run(async()=>{const v=await api('audit/verify');out.className=v.intact?'ok':'bad';out.textContent=v.intact?v.checked+' entries verified. No tampering found.':'Check FAILED after '+v.checked+' entries. Contact the owner.'})}),out)}
async function securityPage(){if(ME.access)return[card('Sign-in',para('Handled by Cloudflare Access. Who can sign in is set in Cloudflare Zero Trust; what they can do is set in Users & Permissions.'),el('button',{textContent:'Sign out',onclick:signOutAccess}))];
const s=await api('security'),out=el('div'),[a,o]=field('Current password','','password'),[b,n]=field('New password (12+ characters)','','password');
return[el('div',{className:'grid'},card('Password','Set'),card('Two-step verification',el('span',{className:s.mfa?'ok':'bad',textContent:s.mfa?'On':'Off'}),el('br'),el('button',{textContent:'Move to a new phone',onclick:run(async()=>{const r=await api('mfa/start','POST',{}),[x,c]=field('Code from the new phone','');out.replaceChildren(card('Scan with your new phone',el('img',{src:r.qr,alt:'Authenticator QR code',width:200}),x,el('button',{className:'go',textContent:'Verify',onclick:run(async()=>{const v=await api('mfa/verify','POST',{code:c.value});codesScreen(v.codes,async()=>{await api('mfa/ack','POST',{});await route()})})})))})})),
card('Recovery codes',el('span',{className:'big',textContent:s.recoveryLeft+' left'}),el('button',{textContent:'Make new codes',onclick:run(async()=>{const r=await api('recovery','POST',{});out.replaceChildren(card('New codes (shown once, old ones no longer work)',el('pre',{textContent:r.codes.join('\n')})))})})),
card('Email alerts',para(s.email?'On for important security events.':'Off. No email service is set up yet.'))),out,await passkeyCard(),await deviceCard(),
card('Active sessions',para('Sessions end after '+s.idleMinutes+' idle minutes or '+s.lifetimeHours+' hours.'),table(['Who','Device','Country','Last seen',''],s.sessions.map(x=>[x.name,browserName(x.device),x.country,when(x.seen),x.current?el('span',{className:'badge',textContent:'This device'}):el('button',{className:'danger',textContent:'Revoke',onclick:run(async()=>{await api('session','DELETE',{id:x.id});await draw()})})])),
el('button',{className:'danger',textContent:'Sign out all my devices',onclick:run(async()=>{if(!confirm('Sign out everywhere, including here?'))return;await api('logout-all','POST',{});ME=null;signIn()})})),
card('Change password',a,b,el('button',{textContent:'Change password',onclick:run(async()=>{await api('password','POST',{current:o.value,password:n.value});await draw();msg('Password changed. Other sessions were signed out.')})})),
card(s.failed24h===null?'My security events':'Security events · '+s.failed24h+' failed attempts in 24 hours',eventRows(s.events),has('audit.view')?go('activity','See all with filters'):null)]}
async function usersPage(){const d=await api('users'),roleList=Object.entries(d.roles).map(([k,v])=>[k,v[0]]),out=el('div'),manage=has('users.manage');
const once=r=>out.replaceChildren(card('Temporary password for '+r.name+' (shown once)',el('pre',{textContent:r.password}),para('They set up their authenticator and choose a new password at first sign-in.')));
const act=(u,body,question)=>run(async()=>{if(question&&!confirm(question))return;const r=await api('user','PATCH',{id:u.id,...body});await draw();if(r.pending)msg('Sent to another Super Admin for approval.');if(r.password)document.getElementById('out').replaceChildren(card('Temporary password for '+r.name,el('pre',{textContent:r.password})))});
out.id='out';const rows=d.users.map(u=>{const sel=select(roleList,u.role);sel.disabled=!manage||u.name===ME.name;sel.onchange=act(u,{action:'role',get role(){return sel.value}},'Change the role of '+u.name+'?');
return[el('div',{},el('b',{textContent:u.name}),el('br'),el('small',{textContent:u.email})),sel,el('span',{className:u.active?'ok':'bad',textContent:u.active?'Active':'Disabled'}),u.mfa?'On':'Not set up',when(u.last_login),
manage&&u.name!==ME.name?el('div',{className:'row'},el('button',{textContent:u.active?'Deactivate':'Activate',onclick:act(u,{action:'active',active:!u.active},(u.active?'Deactivate ':'Activate ')+u.name+'?')}),el('button',{textContent:'Reset password',onclick:act(u,{action:'password'},'Reset the password of '+u.name+'?')}),el('button',{textContent:'Reset 2-step',onclick:act(u,{action:'mfa'},'Reset two-step verification for '+u.name+'?')}),el('button',{textContent:'Sign out',onclick:act(u,{action:'sessions'},'Sign out '+u.name+'?')}),has('audit.view')?go('activity?actor='+u.name,'Activity'):null):'-']});
const list=[out,card('Administrators',table(['Account','Role','Status','2-step','Last login','Actions'],rows))];
if(manage){const[a,n]=field('Username',''),[b,m]=field('Email','','email'),r=select(roleList,'content_manager');
list.push(card('Add administrator',a,b,el('label',{},'Role',r),el('button',{className:'go',textContent:'Create account',onclick:run(async()=>{const v=await api('users','POST',{name:n.value,email:m.value,role:r.value});await draw();if(v.pending)return msg('Sent to another Super Admin for approval.');document.getElementById('out').replaceChildren(card('Temporary password for '+v.name+' (shown once)',el('pre',{textContent:v.password})))})})));
const[c,l]=field('Role name',''),boxes=d.permissions.filter(p=>ME.perms.includes(p)).map(p=>{const[x,i]=field(p,false,'checkbox');return{p,i,x}});
list.push(card('Create a custom role',c,el('div',{className:'grid'},...boxes.map(x=>x.x)),el('button',{textContent:'Create role',onclick:run(async()=>{await api('roles','POST',{label:l.value,permissions:boxes.filter(x=>x.i.checked).map(x=>x.p)});await draw();msg('Role created.')})})));
const custom=Object.entries(d.roles).filter(([id])=>id.startsWith('custom_'));
if(custom.length)list.push(card('Custom roles',...custom.map(([id,[label,perms]])=>{const[x,name]=field('Name',label),checks=d.permissions.filter(p=>ME.perms.includes(p)).map(p=>{const[y,i]=field(p,perms.includes(p),'checkbox');return{p,i,y}});
return el('details',{},el('summary',{textContent:label+' · '+perms.length+' permissions'}),x,el('div',{className:'grid'},...checks.map(c=>c.y)),el('div',{className:'row'},
el('button',{textContent:'Save role',onclick:run(async()=>{await api('roles','PATCH',{id,label:name.value,permissions:checks.filter(c=>c.i.checked).map(c=>c.p)});await draw();msg('Role saved.')})}),
el('button',{className:'danger',textContent:'Delete role',onclick:run(async()=>{if(!confirm('Delete the role '+label+'?'))return;await api('roles','DELETE',{id});await draw();msg('Role deleted.')})})))})))}
return list}
async function activityPage(query){const q=new URLSearchParams(query),search=el('input',{placeholder:'Search event, person or target',value:q.get('q')||'',ariaLabel:'Search'}),cat=select([['','All types'],['security','Security'],['activity','Content']],q.get('category')||''),res=select([['','Any result'],['ok','Success'],['fail','Failed']],q.get('result')||'');
const d=await api('audit?'+q),jump=p=>{const n=new URLSearchParams({q:search.value,category:cat.value,result:res.value,actor:q.get('actor')||'',page:p});location.hash='activity?'+n};
return[card(null,el('div',{className:'row'},search,cat,res,el('button',{className:'go',textContent:'Filter',onclick:()=>jump(1)}))),card(d.total+' events'+(q.get('actor')?' by '+q.get('actor'):''),eventRows(d.rows),el('div',{className:'row'},el('button',{textContent:'Previous',disabled:d.page<=1,onclick:()=>jump(d.page-1)}),'Page '+d.page+' of '+d.pages,el('button',{textContent:'Next',disabled:d.page>=d.pages,onclick:()=>jump(d.page+1)})))]}
function settingsPage(){const f={brand:field('Dashboard name',PREF.brand),timezone:field('Timezone',PREF.timezone)};
const th=select([['system','Follow device'],['light','Light'],['dark','Dark']],PREF.theme),df=select([['short','Short'],['medium','Medium'],['long','Long']],PREF.dateFormat),lang=select([['en','English']],'en'),can=has('settings.configure');
const box=card('Dashboard settings',f.brand[0],el('label',{},'Theme',th),el('label',{},'Language',lang),f.timezone[0],el('label',{},'Date format',df),can?el('button',{className:'go',textContent:'Save settings',onclick:run(async()=>{PREF=await api('preferences','PUT',{brand:f.brand[1].value,theme:th.value,language:lang.value,timezone:f.timezone[1].value,dateFormat:df.value});try{localStorage.removeItem('theme')}catch{}theme(PREF.theme);await draw();msg('Settings saved.')})}):para('Your role can view but not change settings.'));return[box]}

async function bell(){const{items}=await api('notifications');
const d=el('dialog',{},el('h2',{textContent:'Security alerts'}),el('div',{style:'max-height:60vh;overflow:auto'},...(items.length?items.map(n=>el('p',{},el('b',{textContent:n.title}),n.seen?null:el('span',{className:'badge',textContent:'New'}),el('br'),el('small',{textContent:when(n.ts)}))):[para('No alerts.')])),el('button',{textContent:'Close',onclick:()=>d.remove()}));document.body.append(d);d.showModal();await api('notifications','POST',{})}
let drawing=0;
const plainOverview=pages.overview[3];pages.overview[3]=async()=>dashboard([await plainOverview()].flat());
async function draw(){if(!ME||ME.stage!=='full')return;const turn=++drawing,[id,query]=(location.hash.slice(1)||'overview').split('?'),p=pages[id]&&has(pages[id][2])?pages[id]:pages.overview,key=p===pages[id]?id:'overview';
const side=el('nav',{className:'side'+(menuOpen?' open':''),ariaLabel:'Main'},el('strong',{textContent:PREF.brand}));let group='';
for(const[k,v]of Object.entries(pages)){if(!has(v[2]))continue;if(v[0]!==group){group=v[0];side.append(el('h3',{textContent:group}))}const a=go(k,v[1]);if(k===key)a.ariaCurrent='page';if(soonIds.includes(k))a.append(el('span',{className:'badge',textContent:'Soon'}));a.onclick=()=>{menuOpen=false;if(k===key)draw()};side.append(a)}
const search=el('input',{type:'search',placeholder:'Find a page…',ariaLabel:'Find a page',onkeydown:e=>{if(e.key!=='Enter')return;const t=search.value.toLowerCase(),hit=Object.entries(pages).find(([,v])=>has(v[2])&&v[1].toLowerCase().includes(t));if(hit)location.hash=hit[0];else msg('No page found.')}});
const top=el('header',{className:'top'},el('button',{className:'menu',textContent:'☰',ariaLabel:'Menu',onclick:()=>{menuOpen=!menuOpen;side.classList.toggle('open')}}),search,
el('button',{textContent:'🔔',ariaLabel:'Security alerts',onclick:run(bell)}),el('button',{textContent:'◐',ariaLabel:'Light or dark mode',onclick:()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('theme',t)}catch{}theme(t)}}),
el('button',{className:'who',textContent:'👤 '+ME.name,onclick:()=>{location.hash='security'}}),el('button',{textContent:'Sign out',onclick:run(async()=>{if(ME.access)return signOutAccess();await api('logout','POST',{});ME=null;signIn()})}));
const body=el('div',{},para('Loading…'));app.replaceChildren(el('div',{className:'layout'},side,el('div',{},top,el('main',{className:'main'},el('div',{className:'crumbs',textContent:p[0]+' / '+p[1]}),el('h1',{textContent:p[1]}),body))));
try{const nodes=await p[3](query);if(turn===drawing)body.replaceChildren(...nodes.filter(Boolean))}catch(e){if(turn===drawing)body.replaceChildren(card('Could not load this page',para(e.message),el('button',{textContent:'Try again',onclick:draw})))}}
addEventListener('hashchange',()=>{menuOpen=false;draw()});
begin().catch(e=>authBox('Cannot reach the dashboard',para(e.message),el('button',{textContent:'Retry',onclick:()=>location.reload()})));
`;
