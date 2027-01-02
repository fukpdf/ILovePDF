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
.stage{min-height:100vh;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 20% 10%,#ffb066,#d96b12 45%,#0f172a)}
.liquid{position:relative;display:grid;grid-template-columns:1fr 1fr;width:100%;max-width:880px;min-height:560px;background:var(--panel);border-radius:20px;overflow:hidden;box-shadow:0 30px 60px #0007}
.wave{position:absolute;inset:0;background:linear-gradient(160deg,#e8700f,#a8430a);clip-path:ellipse(53% 88% at 0 42%);animation:flowl .9s cubic-bezier(.65,0,.25,1)}
.hello,.pane{position:relative;grid-row:1;animation:rise .5s .45s both}.hello{grid-column:1;color:#fff;padding:36px 44px 36px 36px;max-width:360px}.hello strong{font-size:18px}.hello h2{font-size:32px;line-height:1.1;margin:52px 0 12px;text-transform:uppercase}.hello p{margin:0;max-width:260px}
.pane{grid-column:2;align-self:center;padding:32px 36px}
.alt .wave{clip-path:ellipse(53% 88% at 100% 42%);animation-name:flowr}.alt .hello{grid-column:2;justify-self:end}.alt .pane{grid-column:1}
.orb{position:absolute;border-radius:50%;background:radial-gradient(circle at 32% 28%,#ffd9b0,#f38020 55%,#9a3d06);box-shadow:0 18px 30px #0004;animation:bob 6s ease-in-out infinite alternate}
.o1{width:130px;height:130px;left:22%;bottom:18%}.o2{width:190px;height:190px;left:-60px;bottom:-70px}.o3{width:70px;height:70px;right:-22px;bottom:-22px}
.alt .o1{left:auto;right:22%}.alt .o2{left:auto;right:-60px}.alt .o3{right:auto;left:-22px}
.liquid button.go{margin-top:10px;background:#f38020;border-color:#f38020;color:#0f172a;width:100%}.liquid .pane input:not([type=checkbox]){background:var(--bg);margin-top:4px}
@keyframes flowl{from{clip-path:ellipse(160% 160% at 100% 50%)}}@keyframes flowr{from{clip-path:ellipse(160% 160% at 0 50%)}}@keyframes rise{from{opacity:0;transform:translateY(14px)}}@keyframes bob{to{transform:translateY(-22px) scale(1.08)}}
@media(max-width:700px){.stage{padding:10px;place-items:start center}.liquid{display:block;min-height:0}
.wave,.alt .wave{clip-path:ellipse(105% 230px at 30% 0);animation:drop .9s cubic-bezier(.65,0,.25,1)}.alt .wave{clip-path:ellipse(105% 230px at 70% 0)}
.hello{padding:22px;height:240px;max-width:none}.hello h2{font-size:26px;margin:22px 0 8px}.hello p{max-width:220px}.pane{padding:8px 22px 30px}
.orb,.alt .orb{left:auto;bottom:auto}.o1,.alt .o1{width:86px;height:86px;right:28px;top:96px}.o2,.alt .o2{width:70px;height:70px;right:-22px;top:20px}.o3{display:none}}
@keyframes drop{from{clip-path:ellipse(200% 160% at 50% 0)}}
@media(prefers-reduced-motion:reduce){.wave,.hello,.pane,.orb{animation:none!important}}
.stage{perspective:1200px}.liquid{animation:flip 1s cubic-bezier(.2,.8,.2,1)}
.orb{animation:bob 4s ease-in-out infinite alternate;box-shadow:inset -14px -18px 30px #7c2d0799,inset 8px 10px 18px #fff6,0 28px 36px #0006}.o2{animation-delay:-2s}.o3{animation-delay:-1s}
.orb::before,.orb::after{content:"";position:absolute;inset:4%;border-radius:50%;border:1.5px solid #ffffff70;animation:spin 7s linear infinite}.orb::after{animation:spinx 9s linear infinite}
@keyframes flip{from{opacity:0;transform:rotateY(-22deg) rotateX(8deg) scale(.92)}}@keyframes spin{from{transform:rotateY(0)}to{transform:rotateY(360deg)}}@keyframes spinx{from{transform:rotateX(70deg) rotateZ(0)}to{transform:rotateX(70deg) rotateZ(360deg)}}
@media(prefers-reduced-motion:reduce){.liquid,.orb,.orb::before,.orb::after{animation:none!important}}
.auth img,.pane img{display:block;margin:8px auto;max-width:200px;width:100%;background:#fff;border-radius:8px}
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
