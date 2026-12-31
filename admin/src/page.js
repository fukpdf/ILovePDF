import content from './ui-content.js';
import client from './ui-client.js';
const css = `
:root{--bg:#f6f7f9;--panel:#fff;--line:#e2e8f0;--text:#0f172a;--muted:#556274;--brand:#c2410c;--soft:#fff1e8;--ok:#15803d;--bad:#b91c1c;color-scheme:light}
:root[data-theme=dark]{--bg:#0b1120;--panel:#151e31;--line:#2b3750;--text:#e8edf5;--muted:#9fadc2;--brand:#ea580c;--soft:#2a1a12;--ok:#4ade80;--bad:#f87171;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
button,input,select,textarea{font:inherit;min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:8px 12px}
input:not([type=checkbox]),textarea,select{width:100%}input[type=checkbox]{width:20px;min-height:20px;vertical-align:middle}button{cursor:pointer}:focus-visible{outline:3px solid var(--brand);outline-offset:1px}
button.go{background:var(--brand);border-color:var(--brand);color:#fff;font-weight:700}button.danger{color:var(--bad)}label{display:block;margin-bottom:10px;font-weight:600}
a{color:var(--brand)}h1{font-size:22px;margin:4px 0 16px}h2{font-size:16px;margin:0 0 8px}small,.muted{color:var(--muted)}pre{white-space:pre-wrap;font-size:16px;background:var(--bg);padding:12px;border-radius:10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:12px;overflow-wrap:anywhere}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));margin-bottom:12px}.grid>.card{margin:0}.big{font-size:24px;font-weight:700;display:block}
.badge{display:inline-block;border-radius:99px;padding:0 10px;background:var(--soft);font-size:12px;font-weight:700;white-space:nowrap;align-self:center}.ok{color:var(--ok)}.bad{color:var(--bad)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.row>select,.row>input{width:auto;flex:1;min-width:130px}
.auth{max-width:420px;margin:6vh auto;padding:16px}.auth img{display:block;margin:8px auto;max-width:220px;width:100%;background:#fff;border-radius:8px}
.layout{display:grid;grid-template-columns:240px minmax(0,1fr);min-height:100vh}.side{background:var(--panel);border-right:1px solid var(--line);padding:12px;overflow:auto}
.side strong{display:block;padding:6px 10px 10px;font-size:17px;border-bottom:3px solid var(--brand)}.side h3{font-size:11px;letter-spacing:.08em;color:var(--muted);margin:14px 10px 4px}
.side a{display:flex;justify-content:space-between;gap:6px;padding:9px 10px;border-radius:10px;color:var(--text);text-decoration:none}.side a[aria-current=page]{background:var(--soft);box-shadow:inset 3px 0 var(--brand);font-weight:700}
.top{display:flex;gap:8px;padding:10px 20px;border-bottom:1px solid var(--line);background:var(--panel);align-items:center}.top input{flex:1;min-width:0}.top button{white-space:nowrap}
.main{padding:18px 20px;max-width:1150px;width:100%}.crumbs{font-size:13px;color:var(--muted)}.menu{display:none}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}td,th{white-space:nowrap;text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top}
dialog{border:1px solid var(--line);border-radius:14px;background:var(--panel);color:var(--text);max-width:420px;width:92%}dialog::backdrop{background:#0009}
#msg:not(:empty){position:fixed;left:12px;right:12px;bottom:12px;background:var(--text);color:var(--bg);padding:12px 16px;border-radius:10px;z-index:9}
svg{display:block;width:100%;height:150px}rect{fill:var(--brand)}
@media(max-width:800px){.layout{display:block}.side{position:fixed;inset:0 auto 0 0;width:270px;transform:translateX(-100%);z-index:5;visibility:hidden}.side.open{transform:none;visibility:visible;box-shadow:0 0 40px #0008}.menu{display:block}.top{padding:8px}.main{padding:14px}.who{display:none}}
`;
export default `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ILovePDF Admin</title>
<style nonce="NONCE">${css}</style></head><body><div id="app"><p class="auth">Loading…</p></div><div id="msg" role="status"></div>
<script nonce="NONCE">${content}${client}</script></body></html>`;
