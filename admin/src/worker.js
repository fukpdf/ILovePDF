import page from './page.js';
import { accessOn, verifyAccess } from './access.js';
import { hashPassword } from './lib/crypto.js';
import tools from './tools.js';
import * as auth from './auth.js';
import * as admins from './admins.js';
import * as passkeys from './passkeys.js';
import * as approvals from './approvals.js';
import { sealLog, verifyLog } from './integrity.js';
import * as policies from './policies.js';
import * as delay from './delay.js';
import * as notices from './notices.js';
import { FIELDS, cleanSite } from './site.js';
import { Heavy, heavy } from './heavy.js';
import { useRemoteHashing } from './lib/crypto.js';
import * as devices from './devices.js';
import { send, mailReady } from './mail.js';
import { event, search } from './audit.js';
import { can, covers, roles, PERMISSIONS } from './rbac.js';
import { getSettings, cleanSettings } from './settings.js';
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
const DEFAULTS = { announcement: { show: false, id: '1', title: '', text: '', link: '/', action: 'Open' }, flags: {}, site: {}, cards: {}, docs: {}, ads: { client: '', slots: {}, homeOnly: false }, epoch: 0 };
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
  // Homepage tool cards, keyed by page address. Presentation only: the tool itself keeps working.
  if (key === 'cards') return Object.fromEntries(tools.map(([, , url]) => { const c = v?.[url] || {}, n = Number(c.position);
    return [url, { name: text(c.name, 60).trim(), text: text(c.text, 200).trim(), position: Number.isInteger(n) && n > 0 && n < 1000 ? n : 0, hidden: c.hidden === true, featured: c.featured === true, category: text(c.category, 40).trim() }];
  }).filter(([, c]) => c.name || c.text || c.position || c.hidden || c.featured || c.category));
  throw Error('Unknown setting');
}
// Content changes go to the same audit log as security events.
const log = (env, me, type, before, after) => event(env, me, type, { category: 'activity', meta: { before, after } });
const save = async (env, key, value, me) => {
  const before = (await config(env))[key], after = clean(key, value);
  await env.DB.batch([env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(key, JSON.stringify(after)), log(env, me, 'content.' + key, before, after)]);
};
// Permission needed for each content route. Anything not listed is refused.
function need(path, method, body) {
  if (path === '/admin/api/page') return method === 'PUT' ? (body.publish ? 'website.publish' : 'website.edit') : method === 'DELETE' ? 'website.delete' : null;
  if (path === '/admin/api/import' && method === 'POST') return 'backup.configure';
  if (path === '/admin/api/settings' && method === 'PUT') return { announcement: 'website.publish', flags: 'tools.configure', ads: 'ads.configure', cards: 'tools.configure' }[body.key];
  if (path === '/admin/api/feedback' && method === 'PATCH') return 'inbox.edit';
}

async function api(req, env, url) {
  const path = url.pathname, method = req.method, ip = req.headers.get('cf-connecting-ip') || 'local';
  if (path === '/api/public/config' && method === 'GET') { const { epoch, ...c } = await config(env); return json(c, 200, { 'cache-control': 'public, max-age=60' }); }
  // Every write must come from our own pages.
  if (method !== 'GET' && req.headers.get('origin') !== url.origin) return json({ error: 'Bad origin' }, 403);
  const body = method === 'GET' ? {} : await req.text().then(t => t.length > (path === '/admin/api/import' ? 500000 : 40000) ? null : JSON.parse(t || '{}')).catch(() => null);
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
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
  const reply = r => { const { cookie, ...d } = r; const res = json(d);
    for (const c of [cookie || []].flat()) res.headers.append('set-cookie', c);
    return res; };
  const tooMany = async (key, max, seconds) => await limited(env, key + ':' + b64(await hmac(env.SESSION_SECRET, key === 'ip' || key === 'boot' ? ip : String(me?.id))), max, seconds);
  const slow = () => json({ error: 'Too many attempts. Wait a few minutes.' }, 429);
  let me = null;
  if (path === '/admin/api/status' && method === 'GET') {
    const s = await getSettings(env);
    if (accessOn(env)) return json({ setup: false, access: true, brand: s.brand, theme: s.theme });
    return json({ setup: !await env.DB.prepare('SELECT 1 FROM admin_users LIMIT 1').first(), brand: s.brand, theme: s.theme });
  }
  if (!env.SESSION_SECRET || !env.KEK_1) return json({ error: 'Server secrets are not set' }, 500);
  const access = accessOn(env);
  // With Cloudflare Access on, our own sign-in routes are switched off (code kept for later).
  if (access && /^\/admin\/api\/(bootstrap|login|mfa|passkey|password|stepup|recovery)/.test(path)) return json({ error: 'Sign-in is handled by Cloudflare' }, 404);
  // One-time setup of the first Super Admin. It closes as soon as any account exists.
  if (path === '/admin/api/bootstrap' && method === 'POST') {
    if (await tooMany('boot', 5, 900)) return slow();
    const given = await hmac(env.SESSION_SECRET, text(body.token, 200));
    if (!env.BOOTSTRAP_TOKEN || env.BOOTSTRAP_TOKEN.length < 24 || !same(b64(given), b64(await hmac(env.SESSION_SECRET, env.BOOTSTRAP_TOKEN)))) return json({ error: 'Setup is not available or the setup key is wrong' }, 403);
    let name, email, hash;
    try { name = auth.cleanName(body.name); email = auth.cleanEmail(body.email); hash = await hashPassword(auth.checkPassword(body.password, name)); } catch (e) { return json({ error: e.message }, 400); }
    const id = crypto.randomUUID();
    const made = await env.DB.prepare("INSERT INTO admin_users(id,name,email,password,role) SELECT ?,?,?,?,'super_admin' WHERE NOT EXISTS (SELECT 1 FROM admin_users) RETURNING id").bind(id, name, email, hash).first();
    if (!made) return json({ error: 'Setup is already complete' }, 403);
    await event(env, { id, name }, 'admin.bootstrap', { target: name }).run();
    return reply(await auth.passwordLogin(env, req, name, body.password));
  }
  if (path === '/admin/api/login' && method === 'POST') {
    if (await tooMany('ip', (await getSettings(env)).loginAttempts, 900)) return slow();
    const login = text(body.login, 120).trim().toLowerCase(), key = b64(await hmac(env.SESSION_SECRET, ip + '|' + login));
    const wait = await delay.waiting(env, key);
    if (wait) return json({ error: `Too many wrong attempts. Wait ${wait} seconds.` }, 429);
    const r = await auth.passwordLogin(env, req, login, text(body.password, 128));
    if (r) await delay.clear(env, key);
    else if (await delay.failed(env, key) === 5) {
      const u = await env.DB.prepare('SELECT email FROM admin_users WHERE lower(name)=?1 OR lower(email)=?1').bind(login).first();
      if (u) env.alert(u.email, 'Repeated wrong passwords on your account');
    }
    return r ? reply(r) : json({ error: 'Sign-in failed. Check your details.' }, 401);
  }
  if (access) {
    const claim = await verifyAccess(env, req.headers.get('cf-access-jwt-assertion'));
    if (!claim) return json({ error: 'Sign in with Cloudflare' }, 401);
    const u = await env.DB.prepare('SELECT id,name,email,role FROM admin_users WHERE lower(email)=? AND active=1').bind(claim.email.toLowerCase()).first();
    if (!u) return json({ error: 'This email is not an administrator' }, 403);
    // Sensitive changes need a Cloudflare sign-in from the last 10 minutes.
    me = { ...u, sid: '', stage: 'full', mustChange: false, elevated: claim.iat > Date.now() / 1000 - 600, perms: (await roles(env))[u.role]?.[1] || [] };
    if (path === '/admin/api/me' && !await limited(env, `al:${u.id}:${claim.iat}`, 1, 90000))
      await env.DB.batch([event(env, me, 'login.access'), env.DB.prepare('UPDATE admin_users SET last_login=CURRENT_TIMESTAMP WHERE id=?').bind(u.id)]);
  } else me = await auth.session(env, req);
  if (!me) return json({ error: 'Sign in' }, 401);
  const code = text(body.code, 20).replace(/\s/g, '');
  if (path === '/admin/api/me' && method === 'GET') return json({ access, stage: me.stage, name: me.name, email: me.email, role: me.role, perms: me.stage === 'full' ? me.perms : [], passkey: (await passkeys.list(env, me.id)).length > 0 });
  if (path === '/admin/api/logout' && method === 'POST') {
    await env.DB.batch([env.DB.prepare('DELETE FROM admin_sessions WHERE id=?').bind(me.sid), event(env, me, 'logout')]);
    return json({ ok: true }, 200, { 'set-cookie': auth.COOKIE_CLEAR });
  }
  if (method === 'POST' && me.stage === 'mfa' && path === '/admin/api/mfa') {
    if (await tooMany('otp', 10, 300)) return slow();
    const r = await auth.mfaLogin(env, req, me, code);
    return r ? reply(r) : json({ error: 'Wrong code' }, 401);
  }
  if (method === 'POST' && me.stage === 'mfa' && (path === '/admin/api/passkey-login/options' || path === '/admin/api/passkey-login')) {
    if (await tooMany('otp', 10, 300)) return slow();
    if (path.endsWith('options')) return json(await passkeys.loginOptions(env, req, me));
    const r = await auth.passkeyLogin(env, req, me, body.response);
    return r ? reply(r) : json({ error: 'The passkey was not accepted' }, 401);
  }
  const enrolling = me.stage === 'enroll' || (me.stage === 'full' && me.elevated);
  if (method === 'POST' && path === '/admin/api/mfa/start') return enrolling ? json(await auth.enrollStart(env, me)) : json({ error: 'Confirm your identity first', stepup: me.stage === 'full' }, 403);
  if (method === 'POST' && path === '/admin/api/mfa/verify' && ['enroll', 'full'].includes(me.stage)) {
    if (await tooMany('otp', 10, 300)) return slow();
    const r = await auth.enrollVerify(env, req, me, code);
    return r ? reply(r) : json({ error: 'That code did not match' }, 400);
  }
  if (method === 'POST' && path === '/admin/api/mfa/ack' && me.stage === 'ack') return reply(await auth.acknowledge(env, req, me));
  if (method === 'POST' && path === '/admin/api/password' && ['password', 'full'].includes(me.stage)) {
    if (await tooMany('pw', 5, 900)) return slow();
    try { return reply(await auth.changePassword(env, req, me, body.current, body.password)); } catch (e) { return json({ error: e.message }, 400); }
  }
  // Nothing below is reachable until sign-in is fully complete.
  if (me.stage !== 'full') return json({ error: 'Finish signing in' }, 401);
  const deny = () => json({ error: 'Your role cannot do this' }, 403);
  const reverify = () => json({ error: 'Confirm your identity first', stepup: true }, 403);
  const stmt = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const all = (sql, ...a) => stmt(sql, ...a).all().then(r => r.results);
  if (path === '/admin/api/stepup' && method === 'POST') {
    if (await tooMany('otp', 10, 300)) return slow();
    return await auth.stepUp(env, me, text(body.password, 128), code) ? json({ ok: true }) : json({ error: 'Wrong password or code' }, 403);
  }
  if (path === '/admin/api/recovery' && method === 'POST') return me.elevated ? json({ codes: await auth.recoveryCodes(env, me) }) : reverify();
  if (path === '/admin/api/passkeys') {
    if (method === 'GET') return json({ keys: await passkeys.list(env, me.id) });
    const mine = async () => await stmt('SELECT 1 FROM admin_webauthn_credentials WHERE credential_id=? AND admin_id=?', text(body.id, 500), me.id).first();
    if (method === 'PATCH') {
      const label = text(body.label, 40).trim();
      if (!label || !await mine()) return json({ error: 'Not found' }, 404);
      await env.DB.batch([stmt('UPDATE admin_webauthn_credentials SET label=? WHERE credential_id=?', label, body.id), event(env, me, 'passkey.renamed', { target: me.name })]);
      return json({ ok: true });
    }
    // Adding or removing a sign-in factor needs a fresh password and code.
    if (!me.elevated) return reverify();
    if (method === 'DELETE') {
      if (!await mine()) return json({ error: 'Not found' }, 404);
      await env.DB.batch([stmt('DELETE FROM admin_webauthn_credentials WHERE credential_id=?', body.id), event(env, me, 'passkey.removed', { target: me.name })]);
      env.alert(me.email, 'A passkey was removed');
      return json({ ok: true });
    }
    if (method === 'POST') {
      if (!body.response) return json(await passkeys.registerOptions(env, req, me));
      try { await passkeys.register(env, req, me, body.response, body.label); } catch (e) { return json({ error: e.message }, 400); }
      env.alert(me.email, 'A passkey was added');
      return json({ ok: true });
    }
  }
  if (path === '/admin/api/notifications') {
    if (method === 'GET') return json({ items: await notices.list(env, me.id) });
    if (method === 'POST') { await notices.markRead(env, me.id); return json({ ok: true }); }
  }
  if (path === '/admin/api/devices') {
    const here = await devices.current(req, me.id);
    if (method === 'GET') return json({ devices: await devices.list(env, me.id, here) });
    if (method === 'DELETE') {
      if (!await stmt('SELECT 1 FROM admin_devices WHERE id=? AND admin_id=?', text(body.id, 60), me.id).first()) return json({ error: 'Not found' }, 404);
      await env.DB.batch([...devices.remove(env, me.id, body.id), event(env, me, 'device.removed', { target: me.name })]);
      return json({ ok: true, signedOut: body.id === here });
    }
  }
  if (path === '/admin/api/security' && method === 'GET') {
    const wide = can(me, 'security.manage'), cfg = await getSettings(env), t = Math.floor(Date.now() / 1000);
    const sessions = await all("SELECT s.id,u.name,s.created,s.seen,s.device,s.country FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.stage='full' AND (u.id=?1 OR ?2=1) AND s.seen>?3 AND s.created>?4 ORDER BY s.seen DESC", me.id, wide ? 1 : 0, t - cfg.idleMinutes * 60, t - cfg.lifetimeHours * 3600);
    const mine = "(actor_id=?1 OR target=?2)", seeAll = can(me, 'security.view');
    const events = (await stmt(`SELECT ts,actor,type,target,result FROM admin_audit_logs WHERE category='security' AND (${seeAll ? '1=1 OR ' : ''}${mine}) ORDER BY ts DESC, rowid DESC LIMIT 12`, me.id, me.name).all()).results;
    return json({ sessions: sessions.map(s => ({ ...s, current: s.id === me.sid })), events,
      mfa: !!await stmt('SELECT 1 FROM admin_mfa WHERE admin_id=? AND secret IS NOT NULL', me.id).first(),
      recoveryLeft: (await stmt('SELECT COUNT(*) n FROM admin_recovery_codes WHERE admin_id=?', me.id).first()).n,
      failed24h: seeAll ? (await stmt("SELECT COUNT(*) n FROM admin_audit_logs WHERE result='fail' AND ts>datetime('now','-1 day')").first()).n : null,
      idleMinutes: cfg.idleMinutes, lifetimeHours: cfg.lifetimeHours, email: mailReady(env) });
  }
  if (path === '/admin/api/session' && method === 'DELETE') {
    const s = await stmt('SELECT s.id,u.name,u.role,u.id AS uid FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.id=?', text(body.id, 60)).first();
    if (!s || (s.uid !== me.id && !(can(me, 'security.manage') && covers(me, s.role, await roles(env))))) return deny();
    await env.DB.batch([stmt('DELETE FROM admin_sessions WHERE id=?', s.id), event(env, me, 'session.revoked', { target: s.name })]);
    return json({ ok: true });
  }
  if (path === '/admin/api/logout-all' && method === 'POST') {
    await env.DB.batch([stmt('DELETE FROM admin_sessions WHERE admin_id=?', me.id), event(env, me, 'session.logout_all', { target: me.name })]);
    return json({ ok: true }, 200, { 'set-cookie': auth.COOKIE_CLEAR });
  }
  if (path === '/admin/api/users' && method === 'GET') return can(me, 'users.view') ? json({ users: await admins.list(env), roles: await roles(env), permissions: PERMISSIONS }) : deny();
  if (['/admin/api/users', '/admin/api/user', '/admin/api/roles'].includes(path)) {
    const fn = ({ users: { POST: admins.create }, user: { PATCH: admins.change }, roles: { POST: admins.createRole, PATCH: admins.editRole, DELETE: admins.deleteRole } })[path.split('/').pop()][method];
    if (!can(me, 'users.manage') || !fn) return deny();
    if (!me.elevated) return reverify();
    try {
      const kind = { users: 'create', user: 'change' }[path.split('/').pop()];
      return json((kind && await approvals.gate(env, me, kind, body)) || await fn(env, me, body));
    } catch (e) { console.error(e.message); return json({ error: e.message }, 400); }
  }
  if (path === '/admin/api/policies') {
    if (!can(me, 'approvals.approve')) return deny();
    if (method === 'GET') return json({ values: await policies.active(env), rules: policies.RULES, history: await policies.history(env) });
    if (method !== 'PUT') return deny();
    if (!me.elevated) return reverify();
    try { return json(await approvals.savePolicies(env, me, body)); } catch (e) { console.error(e.message); return json({ error: e.message }, 400); }
  }
  if (path === '/admin/api/approvals') {
    if (!can(me, 'approvals.approve')) return deny();
    if (method === 'GET') return json(await approvals.list(env, me));
    if (method !== 'POST' && method !== 'PUT') return deny();
    if (!me.elevated) return reverify();
    try { return json(method === 'PUT' ? await approvals.policy(env, me, body.on === true) : await approvals.decide(env, me, body)); }
    catch (e) { console.error(e.message); return json({ error: e.message }, 400); }
  }
  if (path === '/admin/api/audit/verify' && method === 'GET') return can(me, 'audit.view') ? json(env.HEAVY ? await heavy(env.HEAVY, { op: 'audit' }) : await verifyLog(env)) : deny();
  if (path === '/admin/api/overview' && method === 'GET') {
    const all = can(me, 'audit.view'), one = async sql => (await env.DB.prepare(sql).first()).n;
    const logins = (await stmt(`SELECT ts,actor,type,target,result FROM admin_audit_logs WHERE type LIKE 'login.%' ${all ? '' : 'AND (actor_id=?1 OR target=?2)'} ORDER BY rowid DESC LIMIT 20`, ...(all ? [] : [me.id, me.name])).all()).results;
    return json({ logins, totals: all ? {
      ...(access ? {} : { 'Active admins without 2-step': await one('SELECT COUNT(*) n FROM admin_users u WHERE active=1 AND NOT EXISTS (SELECT 1 FROM admin_mfa m WHERE m.admin_id=u.id AND m.enabled_at IS NOT NULL)') }),
      'Failed events, last 24 hours': await one("SELECT COUNT(*) n FROM admin_audit_logs WHERE result='fail' AND ts>datetime('now','-1 day')"),
      'Approvals waiting': await one("SELECT COUNT(*) n FROM admin_approvals WHERE status='pending' AND expires>unixepoch()") } : null });
  }
  if (path === '/admin/api/audit' && method === 'GET') return can(me, 'audit.view') ? json(await search(env, url.searchParams)) : deny();
  if (path === '/admin/api/preferences') {
    if (method === 'GET') return json(await getSettings(env));
    if (method !== 'PUT' || !can(me, 'settings.configure')) return deny();
    const before = await getSettings(env); let value;
    try { value = cleanSettings({ ...body, idleMinutes: before.idleMinutes, lifetimeHours: before.lifetimeHours }); } catch (e) { return json({ error: e.message }, 400); }
    // Session policy is a security setting.
    if (value.idleMinutes !== before.idleMinutes || value.lifetimeHours !== before.lifetimeHours) { if (!can(me, 'security.manage')) return deny(); if (!me.elevated) return reverify(); }
    await env.DB.batch([...Object.entries(value).map(([k, v]) => stmt('INSERT INTO admin_settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2', k, JSON.stringify(v))), event(env, me, 'settings.changed', { meta: { before, after: value } })]);
    return json(value);
  }
  // Restoring a backup, ads and tool switches need a fresh password and code.
  if (((path === '/admin/api/import' && method === 'POST') || (path === '/admin/api/settings' && method === 'PUT' && ['ads', 'flags'].includes(body.key))) && !me.elevated) return reverify();
  if (path === '/admin/api/docs') {
    if (!can(me, 'website.edit')) return deny();
    const published = (await config(env)).docs, all = async sql => (await env.DB.prepare(sql).all()).results;
    const parsed = async sql => (await all(sql)).map(r => ({ ...r, data: JSON.parse(r.data) }));
    if (method === 'GET') return json({ pages: ['/about', '/privacy', '/terms', '/disclaimer', '/contact', '/cookies', '/help'], published,
      drafts: Object.fromEntries((await parsed('SELECT path,data FROM admin_doc_drafts')).map(r => [r.path, r.data])),
      versions: await parsed('SELECT path,ts,actor,data FROM admin_doc_versions ORDER BY id DESC LIMIT 20') });
    const page = body.path, action = body.action;
    if (method !== 'PUT' || !(['/about', '/privacy', '/terms', '/disclaimer', '/contact', '/cookies', '/help'].includes(page) || /^\/page\?p=[a-z0-9-]{1,40}$/.test(page)) || !['draft', 'publish', 'original'].includes(action)) return json({ error: 'Unknown page or action' }, 400);
    if (action !== 'draft') {
      if (!can(me, 'website.publish')) return deny();
      if (!me.elevated) return reverify();
    }
    const doc = { title: text(body.title, 100).trim(), body: String(body.body ?? '') };
    if (action !== 'original' && (!doc.title || !doc.body.trim())) return json({ error: 'Give a title and text' }, 400);
    if (doc.body.length > 15000) return json({ error: 'Text is too long (15,000 characters at most)' }, 400);
    if (action === 'draft') await env.DB.batch([stmt('INSERT INTO admin_doc_drafts VALUES(?1,?2) ON CONFLICT(path) DO UPDATE SET data=?2', page, JSON.stringify(doc)), event(env, me, 'content.doc_draft', { category: 'activity', target: page })]);
    else {
      const next = { ...published };
      if (action === 'publish') next[page] = { ...doc, updated: new Date().toISOString().slice(0, 10) }; else delete next[page];
      await env.DB.batch([stmt('DELETE FROM admin_doc_drafts WHERE path=?', page),
        stmt("INSERT INTO settings VALUES('docs',?1) ON CONFLICT(key) DO UPDATE SET value=?1", JSON.stringify(next)),
        ...(action === 'publish' ? [stmt('INSERT INTO admin_doc_versions(path,actor,data) VALUES(?,?,?)', page, me.name, JSON.stringify(doc))] : []),
        event(env, me, 'content.doc_' + action, { category: 'activity', target: page })]);
    }
    return json({ ok: true });
  }
  // Each administrator's own dashboard layout.
  if (path === '/admin/api/dashboard') {
    const ids = ['welcome', 'security', 'actions', 'activity', 'statistics'];
    if (method === 'GET') return json({ layout: JSON.parse((await stmt('SELECT data FROM admin_dashboard_prefs WHERE admin_id=?', me.id).first())?.data || 'null') });
    if (method !== 'PUT') return deny();
    const list = v => [...new Set(Array.isArray(v) ? v : [])].filter(x => ids.includes(x));
    await stmt('INSERT INTO admin_dashboard_prefs VALUES(?1,?2) ON CONFLICT(admin_id) DO UPDATE SET data=?2', me.id, JSON.stringify({ order: list(body.order), hidden: list(body.hidden) })).run();
    return json({ ok: true });
  }
  if (path === '/admin/api/site') {
    if (!can(me, 'website.publish')) return deny();
    const current = cleanSite((await config(env)).site);
    const rows = async sql => (await env.DB.prepare(sql).all()).results;
    if (method === 'GET') return json({ fields: FIELDS, values: current,
      versions: (await rows('SELECT id,ts,actor,data FROM admin_site_versions ORDER BY id DESC LIMIT 20')).map(r => ({ id: r.id, ts: r.ts, actor: r.actor, values: JSON.parse(r.data) })),
      summary: { 'PDF tools': tools.length, 'Tools switched off': Object.values((await config(env)).flags).filter(f => f.off).length,
        'Active administrators': (await rows('SELECT COUNT(*) n FROM admin_users WHERE active=1'))[0].n, 'Maintenance': current.maintenance ? 'ON' : 'Off',
        'Failed events, 24h': (await rows("SELECT COUNT(*) n FROM admin_audit_logs WHERE result='fail' AND ts>datetime('now','-1 day')"))[0].n,
        'Database size (KB)': Math.round(((await env.DB.prepare('SELECT 1').run()).meta.size_after || 0) / 1024) || 'not reported',
        'Address': new URL(req.url).hostname },
      draft: JSON.parse((await stmt("SELECT data FROM admin_doc_drafts WHERE path='#site'").first())?.data || 'null') });
    if (method !== 'PUT') return deny();
    let next;
    try { next = cleanSite(body); } catch (e) { return json({ error: e.message }, 400); }
    if (body.draftOnly === true) {
      await stmt("INSERT INTO admin_doc_drafts VALUES('#site',?1) ON CONFLICT(path) DO UPDATE SET data=?1", JSON.stringify(next)).run();
      return json({ ok: true });
    }
    if (['maintenance', 'maintenanceFrom', 'maintenanceUntil'].some(k => next[k] !== current[k]) && !me.elevated) return reverify();
    const changed = FIELDS.map(f => f.key).filter(k => next[k] !== current[k]);
    if (!changed.length) return json({ ok: true, changed });
    const version = (actor, v) => stmt('INSERT INTO admin_site_versions(actor,data) VALUES(?,?)', actor, JSON.stringify(v));
    const empty = !(await rows('SELECT 1 FROM admin_site_versions LIMIT 1')).length;
    await env.DB.batch([...(empty ? [version('before first change', current)] : []), version(me.name, next),
      stmt("DELETE FROM admin_doc_drafts WHERE path='#site'"),
      stmt("INSERT INTO settings VALUES('site',?1) ON CONFLICT(key) DO UPDATE SET value=?1", JSON.stringify(next)),
      stmt("INSERT INTO admin_notifications(admin_id,title) SELECT id,? FROM admin_users WHERE active=1 AND id<>? AND role='super_admin'",
        next.maintenance !== current.maintenance ? `Maintenance turned ${next.maintenance ? 'on' : 'off'} by ${me.name}` : `Website settings changed by ${me.name}`, me.id),
      log(env, me, 'content.site', Object.fromEntries(changed.map(k => [k, current[k]])), Object.fromEntries(changed.map(k => [k, next[k]])))]);
    return json({ ok: true, changed });
  }
  if (path === '/admin/api/state' && method === 'GET') {
    const c = await config(env), show = (p, v, empty) => can(me, p) ? v() : empty;
    return json({ announcement: c.announcement, flags: c.flags, cards: c.cards, ads: c.ads, tools,
      stats: await show('analytics.view', () => overview(env), null),
      pages: await show('website.view', () => all('SELECT * FROM pages ORDER BY path'), []),
      revisions: await show('website.view', () => all('SELECT * FROM content_revisions ORDER BY id DESC LIMIT 30'), []),
      feedback: await show('inbox.view', () => all('SELECT * FROM feedback ORDER BY id DESC LIMIT 500'), []) });
  }
  const permission = need(path, method, body);
  if (!permission) return json({ error: 'Not found' }, 404);
  if (!can(me, permission)) return deny();
  const note = (e, type, before, after) => log(e, me, type, before, after);
  if (path === '/admin/api/page' && method === 'PUT') {
    let p; try { p = cleanPage(body.path, body.value); } catch (e) { return json({ error: e.message }, 400); }
    const old = await env.DB.prepare('SELECT live FROM pages WHERE path=?').bind(body.path).first(), live = body.publish === true ? JSON.stringify(p) : old?.live ?? null;
    await env.DB.batch([env.DB.prepare('INSERT INTO pages VALUES(?1,?2,?3) ON CONFLICT(path) DO UPDATE SET draft=?2,live=?3').bind(body.path, JSON.stringify(p), live),
      ...(body.publish === true ? [env.DB.prepare('INSERT INTO content_revisions(path,actor,data) VALUES(?,?,?)').bind(body.path, me.name, live)] : []), note(env, (body.publish ? 'publish ' : 'draft ') + body.path, old?.live ? JSON.parse(old.live) : null, p)]);
    return json({ ok: true, cache: body.publish ? await purge(env, body.path) : '' });
  }
  if (path === '/admin/api/page' && method === 'DELETE') {
    await env.DB.batch([env.DB.prepare('DELETE FROM pages WHERE path=?').bind(String(body.path)), note(env, 'delete page ' + text(body.path, 100), null, null)]);
    return json({ ok: true, cache: await purge(env, text(body.path, 100)) });
  }
  if (path === '/admin/api/import' && method === 'POST') {
    let settings, pages;
    try {
      // Validate everything before writing anything.
      if ((body.pages || []).length > 30) throw Error('Too many pages for one restore (30 at most)');
      settings = ['announcement', 'flags', 'ads', 'cards'].filter(k => body.settings?.[k]).map(k => [k, clean(k, body.settings[k])]);
      pages = (body.pages || []).map(p => [p.path, JSON.stringify(cleanPage(p.path, JSON.parse(p.draft))), p.live ? JSON.stringify(cleanPage(p.path, JSON.parse(p.live))) : null]);
    } catch (e) { return json({ error: 'Backup rejected: ' + e.message }, 400); }
    await env.DB.batch([...settings.map(([k, v]) => env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(k, JSON.stringify(v))),
      ...pages.map(p => env.DB.prepare('INSERT INTO pages VALUES(?1,?2,?3) ON CONFLICT(path) DO UPDATE SET draft=?2,live=?3').bind(...p)),
      note(env, 'import backup', null, { settings: settings.map(s => s[0]), pages: pages.length })]);
    return json({ ok: true });
  }
  if (path === '/admin/api/state') {
    const all = sql => env.DB.prepare(sql).all().then(r => r.results);
    return json({ ...await config(env), me: { name: me.name, role: me.role }, tools, stats: await overview(env), pages: await all('SELECT * FROM pages ORDER BY path'),
      feedback: me.role === 'viewer' ? [] : await all('SELECT * FROM feedback ORDER BY id DESC LIMIT 500'), audit: me.role === 'super' ? await all('SELECT * FROM audit ORDER BY id DESC LIMIT 100') : [] });
  }
  if (path === '/admin/api/settings' && method === 'PUT') {
    try { await save(env, body.key, body.value || {}, me); } catch (e) { return json({ error: e.message }, 400); }
    return json({ ok: true });
  }
  if (path === '/admin/api/feedback' && method === 'PATCH') {
    if (!['open', 'investigating', 'resolved'].includes(body.status)) return json({ error: 'Bad status' }, 400);
    const old = await env.DB.prepare('SELECT status FROM feedback WHERE id=?').bind(body.id | 0).first();
    if (!old) return json({ error: 'Not found' }, 404);
    await env.DB.batch([env.DB.prepare('UPDATE feedback SET status=? WHERE id=?').bind(body.status, body.id | 0), note(env, `feedback #${body.id | 0}`, old.status, body.status)]);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

export { Heavy };
export default {
  async scheduled(controller, env) { await auth.purgeSessions(env); await sealLog(env); await env.DB.prepare('DELETE FROM admin_webauthn_challenges WHERE expires<?').bind(Math.floor(Date.now() / 1000)).run(); await env.DB.prepare('DELETE FROM hits WHERE reset<?').bind(Math.floor(Date.now() / 1000)).run(); },
  async fetch(req, env, ctx) {
    if (env.HEAVY) useRemoteHashing(body => heavy(env.HEAVY, body));
    const url = new URL(req.url);
    // Emails are sent after the response, so they never slow or fail a request.
    const scoped = { ...env, alert: (to, what) => ctx.waitUntil(Promise.all([send(env, to, what), notices.add(env, to, what)]).catch(e => console.error(e.message))) };
    // Seal new audit entries shortly after they are written.
    if (url.pathname.startsWith('/admin/api/')) ctx.waitUntil(new Promise(r => setTimeout(r, 1000)).then(() => sealLog(env)).catch(e => console.error(e.message)));
    if (url.pathname.startsWith('/admin/api/') || url.pathname.startsWith('/api/public/')) return api(req, scoped, url).catch(e => { console.error(e); return json({ error: 'Server error' }, 500); });
    if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return env.SEO_REWRITE === '1' ? rewrite(req, env) : new Response('Not found', { status: 404 });
    const nonce = crypto.randomUUID();
    return new Response(page.replaceAll('NONCE', nonce), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'` } });
  }
};
