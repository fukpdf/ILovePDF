import page from './page.js';
import tools from './tools.js';
import * as auth from './auth.js';
import { cleanPage, cleanAds, count, overview, purge, rewrite } from './more.js';

const enc = new TextEncoder();
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmac = async (key, data, hash = 'SHA-256') => crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash }, false, ['sign']), typeof data === 'string' ? enc.encode(data) : data);
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

async function limited(env, key, max, seconds) {
  const now = Math.floor(Date.now() / 1000);
  const r = await env.DB.prepare('INSERT INTO hits VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset<?3 THEN 1 ELSE n+1 END, reset=CASE WHEN reset<?3 THEN ?2 ELSE reset END RETURNING n').bind(key, now + seconds, now).first();
  return r.n > max;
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
const log = (env, action, before, after, actor) => env.DB.prepare('INSERT INTO audit(actor,action,before,after) VALUES(?,?,?,?)').bind(actor, action, JSON.stringify(before), JSON.stringify(after));
const save = async (env, key, value, actor) => {
  const before = (await config(env))[key], after = clean(key, value);
  await env.DB.batch([env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(key, JSON.stringify(after)), log(env, key, before, after, actor)]);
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
    // Per address, so a stranger cannot lock the owner out.
    if (await limited(env, 'login:' + b64(await hmac(env.SESSION_SECRET, ip)), 10, 900)) return json({ error: 'Too many attempts. Wait 15 minutes.' }, 429);
    const who = await auth.login(env, limited, req, body);
    if (!who) { await log(env, 'login failed', null, req.cf?.country || '?', '-').run(); return json({ error: 'Wrong name, password or code' }, 401); }
    await log(env, who.recovery ? 'login with recovery code' : 'login', null, null, who.name).run();
    return json({ ok: true }, 200, { 'set-cookie': who.cookie });
  }
  const me = await auth.session(env, req);
  if (!me) return json({ error: 'Sign in' }, 401);
  if (!auth.allowed(me.role, method, path, body)) return json({ error: 'Your role cannot do this' }, 403);
  // Every audit entry below carries the signed-in name.
  const note = (e, action, before, after) => log(e, action, before, after, me.name);
  const drop = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  if (path === '/api/admin/logout' && method === 'POST') {
    await drop('DELETE FROM sessions WHERE id=?', me.id).run();
    return json({ ok: true }, 200, { 'set-cookie': '__Host-admin=; Path=/; Secure; Max-Age=0' });
  }
  if (path === '/api/admin/logout-all' && method === 'POST') {
    await env.DB.batch([me.role === 'super' ? drop('DELETE FROM sessions') : drop('DELETE FROM sessions WHERE user=?', me.name), note(env, 'sign out everywhere', null, null)]);
    return json({ ok: true });
  }
  if (path === '/api/admin/security') return json(await auth.security(env, me));
  if (path === '/api/admin/session' && method === 'DELETE') {
    await env.DB.batch([drop('DELETE FROM sessions WHERE id=?1 AND (user=?2 OR ?3=1)', String(body.id), me.name, me.role === 'super' ? 1 : 0), note(env, 'session revoked', null, null)]);
    return json({ ok: true });
  }
  // Sensitive actions need a fresh authenticator code.
  if (path === '/api/admin/recovery' && method === 'POST') {
    if (!await auth.useCode(env, limited, me.name, String(body.code))) return json({ error: 'Enter a new authenticator code' }, 403);
    const codes = await auth.newRecovery(env, me.name);
    await note(env, 'recovery codes regenerated', null, null).run();
    return json({ codes });
  }
  if (path === '/api/admin/user' && (method === 'POST' || method === 'DELETE')) {
    if (!await auth.useCode(env, limited, me.name, String(body.code))) return json({ error: 'Enter a new authenticator code' }, 403);
    if (method === 'DELETE') {
      if (body.name === me.name) return json({ error: 'You cannot remove yourself' }, 400);
      await auth.removeAdmin(env, String(body.name));
      await note(env, 'admin removed ' + text(body.name, 32), null, null).run();
      return json({ ok: true });
    }
    let made; try { made = await auth.addAdmin(env, body); } catch (e) { return json({ error: e.message }, 400); }
    await note(env, 'admin added ' + made.name, null, made.role).run();
    return json(made);
  }
  if (path === '/api/admin/page' && method === 'PUT') {
    let p; try { p = cleanPage(body.path, body.value); } catch (e) { return json({ error: e.message }, 400); }
    const old = await env.DB.prepare('SELECT live FROM pages WHERE path=?').bind(body.path).first(), live = body.publish === true ? JSON.stringify(p) : old?.live ?? null;
    await env.DB.batch([env.DB.prepare('INSERT INTO pages VALUES(?1,?2,?3) ON CONFLICT(path) DO UPDATE SET draft=?2,live=?3').bind(body.path, JSON.stringify(p), live), note(env, (body.publish ? 'publish ' : 'draft ') + body.path, old?.live ? JSON.parse(old.live) : null, p)]);
    return json({ ok: true, cache: body.publish ? await purge(env, body.path) : '' });
  }
  if (path === '/api/admin/page' && method === 'DELETE') {
    await env.DB.batch([env.DB.prepare('DELETE FROM pages WHERE path=?').bind(String(body.path)), note(env, 'delete page ' + text(body.path, 100), null, null)]);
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
      note(env, 'import backup', null, { settings: settings.map(s => s[0]), pages: pages.length })]);
    return json({ ok: true });
  }
  if (path === '/api/admin/state') {
    const all = sql => env.DB.prepare(sql).all().then(r => r.results);
    return json({ ...await config(env), me: { name: me.name, role: me.role }, tools, stats: await overview(env), pages: await all('SELECT * FROM pages ORDER BY path'),
      feedback: me.role === 'viewer' ? [] : await all('SELECT * FROM feedback ORDER BY id DESC LIMIT 500'), audit: me.role === 'super' ? await all('SELECT * FROM audit ORDER BY id DESC LIMIT 100') : [] });
  }
  if (path === '/api/admin/settings' && method === 'PUT') {
    try { await save(env, body.key, body.value || {}, me.name); } catch (e) { return json({ error: e.message }, 400); }
    return json({ ok: true });
  }
  if (path === '/api/admin/feedback' && method === 'PATCH') {
    if (!['open', 'investigating', 'resolved'].includes(body.status)) return json({ error: 'Bad status' }, 400);
    const old = await env.DB.prepare('SELECT status FROM feedback WHERE id=?').bind(body.id | 0).first();
    if (!old) return json({ error: 'Not found' }, 404);
    await env.DB.batch([env.DB.prepare('UPDATE feedback SET status=? WHERE id=?').bind(body.status, body.id | 0), note(env, `feedback #${body.id | 0}`, old.status, body.status)]);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

export default {
  async scheduled(event, env) { await auth.purgeSessions(env); await env.DB.prepare('DELETE FROM hits WHERE reset<?').bind(Math.floor(Date.now() / 1000)).run(); },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return api(req, env, url).catch(e => { console.error(e); return json({ error: 'Server error' }, 500); });
    if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return env.SEO_REWRITE === '1' ? rewrite(req, env) : new Response('Not found', { status: 404 });
    const nonce = crypto.randomUUID();
    return new Response(page.replaceAll('NONCE', nonce), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'` } });
  }
};
