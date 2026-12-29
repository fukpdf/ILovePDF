import page from './page.js';
import tools from './tools.js';
import { cleanPage, cleanAds, count, overview, purge, rewrite } from './more.js';

const enc = new TextEncoder();
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmac = async (key, data, hash = 'SHA-256') => crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash }, false, ['sign']), typeof data === 'string' ? enc.encode(data) : data);
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

// Authenticator-app code (RFC 6238), one step of clock drift allowed. Returns the matched step or 0.
async function totp(secret, code) {
  let bits = '';
  for (const c of secret.replace(/[\s=]/g, '').toUpperCase()) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  const key = new Uint8Array(bits.match(/.{8}/g).map(x => parseInt(x, 2)));
  const now = Math.floor(Date.now() / 30000);
  for (const step of [now - 1, now, now + 1]) {
    const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(4, step);
    const h = new Uint8Array(await hmac(key, msg.buffer, 'SHA-1')), o = h[19] & 15;
    const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6;
    if (same(String(n).padStart(6, '0'), code)) return step;
  }
  return 0;
}
async function limited(env, key, max, seconds) {
  const now = Math.floor(Date.now() / 1000);
  const r = await env.DB.prepare('INSERT INTO hits VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset<?3 THEN 1 ELSE n+1 END, reset=CASE WHEN reset<?3 THEN ?2 ELSE reset END RETURNING n').bind(key, now + seconds, now).first();
  return r.n > max;
}
async function session(req, env) {
  const [exp, sig] = (req.headers.get('cookie')?.match(/(?:^|; )__Host-admin=([^;]+)/)?.[1] || '').split('.');
  return !!sig && +exp > Date.now() && same(sig, b64(await hmac(env.SESSION_SECRET, exp + '.' + (await config(env)).epoch)));
}
const DEFAULTS = { announcement: { show: false, id: '1', title: '', text: '', link: '/', action: 'Open' }, flags: {}, ads: { client: '', slots: {}, homeOnly: false }, epoch: 0 };
async function config(env) {
  const { results } = await env.DB.prepare('SELECT key,value FROM settings').all();
  return { ...DEFAULTS, ...Object.fromEntries(results.map(r => [r.key, JSON.parse(r.value)])) };
}
const text = (v, n) => String(v ?? '').slice(0, n);
function clean(key, v) {
  if (key === 'announcement') {
    const link = text(v.link, 200);
    if (!/^(\/(?!\/)|https:\/\/)/.test(link)) throw Error('Link must start with / or https://');
    return { show: v.show === true, id: String(Date.now()), title: text(v.title, 100), text: text(v.text, 300), link, action: text(v.action, 40) };
  }
  if (key === 'flags') return Object.fromEntries(tools.filter(([id]) => v[id]).map(([id]) => [id, { off: v[id].off === true, note: text(v[id].note, 200) }]).filter(([, f]) => f.off || f.note));
  if (key === 'ads') return cleanAds(v);
  throw Error('Unknown setting');
}
const log = (env, action, before, after) => env.DB.prepare('INSERT INTO audit(actor,action,before,after) VALUES(?,?,?,?)').bind('admin', action, JSON.stringify(before), JSON.stringify(after));
const save = async (env, key, value) => {
  const before = (await config(env))[key], after = clean(key, value);
  await env.DB.batch([env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(key, JSON.stringify(after)), log(env, key, before, after)]);
};

async function api(req, env, url) {
  const path = url.pathname, method = req.method, ip = req.headers.get('cf-connecting-ip') || 'local';
  if (path === '/api/public/config' && method === 'GET') { const { epoch, ...c } = await config(env); return json(c, 200, { 'cache-control': 'public, max-age=60' }); }
  // Every write must come from our own pages.
  if (method !== 'GET' && req.headers.get('origin') !== url.origin) return json({ error: 'Bad origin' }, 403);
  const body = method === 'GET' ? {} : await req.text().then(t => t.length > (path === '/api/admin/import' ? 500000 : 20000) ? null : JSON.parse(t || '{}')).catch(() => null);
  if (!body) return json({ error: 'Bad request' }, 400);
  if (path === '/api/public/event' && method === 'POST') {
    if (!['view', 'ok', 'error'].includes(body.event) || !(body.tool === 'home' || tools.some(t => t[0] === body.tool))) return json({ error: 'Bad event' }, 400);
    if (await limited(env, 'ev:' + b64(await hmac(env.SESSION_SECRET, ip)), 200, 3600)) return json({ error: 'Slow down' }, 429);
    await count(env, body.event, body.tool, req.cf?.country || '??');
    return json({ ok: true });
  }
  if (path === '/api/public/feedback' && method === 'POST') {
    if (await limited(env, 'fb:' + b64(await hmac(env.SESSION_SECRET, ip)), 5, 3600)) return json({ error: 'Too many reports' }, 429);
    if (!text(body.message, 2000).trim()) return json({ error: 'Message required' }, 400);
    await env.DB.prepare('INSERT INTO feedback(kind,tool,message,contact) VALUES(?,?,?,?)').bind(body.kind === 'contact' ? 'contact' : 'bug', text(body.tool, 60), text(body.message, 2000), text(body.contact, 200)).run();
    return json({ ok: true });
  }
  if (path === '/api/admin/login' && method === 'POST') {
    if (!env.ADMIN_PASSWORD || !env.TOTP_SECRET || !env.SESSION_SECRET) return json({ error: 'Secrets are not set' }, 500);
    if (await limited(env, 'login', 10, 900)) return json({ error: 'Too many attempts. Wait 15 minutes.' }, 429);
    const step = await totp(env.TOTP_SECRET, text(body.code, 6));
    const ok = same(b64(await hmac(env.SESSION_SECRET, text(body.password, 200))), b64(await hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD)));
    // A code works once only.
    if (!ok || !step || await limited(env, 'code:' + step, 1, 120)) { await log(env, 'login failed', null, req.cf?.country || '?').run(); return json({ error: 'Wrong password or code' }, 401); }
    const exp = String(Date.now() + 8 * 3600e3);
    await log(env, 'login', null, null).run();
    return json({ ok: true }, 200, { 'set-cookie': `__Host-admin=${exp}.${b64(await hmac(env.SESSION_SECRET, exp + '.' + (await config(env)).epoch))}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800` });
  }
  if (!await session(req, env)) return json({ error: 'Sign in' }, 401);
  if (path === '/api/admin/logout') return json({ ok: true }, 200, { 'set-cookie': '__Host-admin=; Path=/; Secure; Max-Age=0' });
  if (path === '/api/admin/logout-all' && method === 'POST') {
    const e = (await config(env)).epoch;
    await env.DB.batch([env.DB.prepare("INSERT INTO settings VALUES('epoch',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(String(e + 1)), log(env, 'sign out everywhere', null, null)]);
    return json({ ok: true });
  }
  if (path === '/api/admin/page' && method === 'PUT') {
    let p; try { p = cleanPage(body.path, body.value); } catch (e) { return json({ error: e.message }, 400); }
    const old = await env.DB.prepare('SELECT live FROM pages WHERE path=?').bind(body.path).first(), live = body.publish === true ? JSON.stringify(p) : old?.live ?? null;
    await env.DB.batch([env.DB.prepare('INSERT INTO pages VALUES(?1,?2,?3) ON CONFLICT(path) DO UPDATE SET draft=?2,live=?3').bind(body.path, JSON.stringify(p), live), log(env, (body.publish ? 'publish ' : 'draft ') + body.path, old?.live ? JSON.parse(old.live) : null, p)]);
    return json({ ok: true, cache: body.publish ? await purge(env, body.path) : '' });
  }
  if (path === '/api/admin/page' && method === 'DELETE') {
    await env.DB.batch([env.DB.prepare('DELETE FROM pages WHERE path=?').bind(String(body.path)), log(env, 'delete page ' + text(body.path, 100), null, null)]);
    return json({ ok: true, cache: await purge(env, text(body.path, 100)) });
  }
  if (path === '/api/admin/import' && method === 'POST') {
    let settings, pages;
    try {
      // Validate everything before writing anything.
      settings = ['announcement', 'flags', 'ads'].filter(k => body.settings?.[k]).map(k => [k, clean(k, body.settings[k])]);
      pages = (body.pages || []).map(p => [p.path, JSON.stringify(cleanPage(p.path, JSON.parse(p.draft))), p.live ? JSON.stringify(cleanPage(p.path, JSON.parse(p.live))) : null]);
    } catch (e) { return json({ error: 'Backup rejected: ' + e.message }, 400); }
    await env.DB.batch([...settings.map(([k, v]) => env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(k, JSON.stringify(v))),
      ...pages.map(p => env.DB.prepare('INSERT INTO pages VALUES(?1,?2,?3) ON CONFLICT(path) DO UPDATE SET draft=?2,live=?3').bind(...p)),
      log(env, 'import backup', null, { settings: settings.map(s => s[0]), pages: pages.length })]);
    return json({ ok: true });
  }
  if (path === '/api/admin/state') {
    const all = sql => env.DB.prepare(sql).all().then(r => r.results);
    return json({ ...await config(env), tools, stats: await overview(env), pages: await all('SELECT * FROM pages ORDER BY path'), feedback: await all('SELECT * FROM feedback ORDER BY id DESC LIMIT 500'), audit: await all('SELECT * FROM audit ORDER BY id DESC LIMIT 100') });
  }
  if (path === '/api/admin/settings' && method === 'PUT') {
    try { await save(env, body.key, body.value || {}); } catch (e) { return json({ error: e.message }, 400); }
    return json({ ok: true });
  }
  if (path === '/api/admin/feedback' && method === 'PATCH') {
    if (!['open', 'investigating', 'resolved'].includes(body.status)) return json({ error: 'Bad status' }, 400);
    const old = await env.DB.prepare('SELECT status FROM feedback WHERE id=?').bind(body.id | 0).first();
    if (!old) return json({ error: 'Not found' }, 404);
    await env.DB.batch([env.DB.prepare('UPDATE feedback SET status=? WHERE id=?').bind(body.status, body.id | 0), log(env, `feedback #${body.id | 0}`, old.status, body.status)]);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

export default {
  async scheduled(event, env) { await env.DB.prepare('DELETE FROM hits WHERE reset<?').bind(Math.floor(Date.now() / 1000)).run(); },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return api(req, env, url).catch(e => { console.error(e); return json({ error: 'Server error' }, 500); });
    if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return env.SEO_REWRITE === '1' ? rewrite(req, env) : new Response('Not found', { status: 404 });
    const nonce = crypto.randomUUID();
    return new Response(page.replaceAll('NONCE', nonce), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'` } });
  }
};
