// Accounts, sessions, recovery codes and roles (Phase 1).
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sha = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const hmac = async (key, data, hash = 'SHA-256') => crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash }, false, ['sign']), data);
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const random32 = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => B32[x % 32]).join('');
const IDLE = 30 * 60, LIFE = 8 * 3600;
const now = () => Math.floor(Date.now() / 1000);

export const ROLES = ['super', 'editor', 'viewer'];
// Deny by default: a role may only do what is listed here.
export function allowed(role, method, path, body) {
  if (role === 'super') return true;
  if (['/api/admin/state', '/api/admin/logout', '/api/admin/logout-all', '/api/admin/security', '/api/admin/recovery', '/api/admin/session'].includes(path)) return true;
  if (role !== 'editor') return false;
  if (path === '/api/admin/page' || path === '/api/admin/feedback') return true;
  return path === '/api/admin/settings' && ['announcement', 'flags'].includes(body.key);
}

async function totp(secret, code) {
  let bits = '';
  for (const c of secret.replace(/[\s=]/g, '').toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = new Uint8Array(bits.match(/.{8}/g).map(x => parseInt(x, 2)));
  const t = Math.floor(Date.now() / 30000);
  for (const step of [t - 1, t, t + 1]) {
    const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(4, step);
    const h = new Uint8Array(await hmac(key, msg.buffer, 'SHA-1')), o = h[19] & 15;
    const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6;
    if (same(String(n).padStart(6, '0'), code)) return step;
  }
  return 0;
}
// Workers caps PBKDF2 at 100,000 iterations.
const pbkdf2 = async (password, salt) => b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']), 256));
const vault = async env => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.ENC_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(env, value, name) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, await vault(env), enc.encode(value)));
}
async function open(env, sealed, name) {
  const [iv, data] = sealed.split('.');
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(name) }, await vault(env), unb64(data)));
}

// The owner account comes from Worker secrets; other admins live in D1.
async function account(env, name) {
  if (name === 'owner') return { name, role: 'super', secret: env.TOTP_SECRET, check: async p => same(await sha(p), await sha(env.ADMIN_PASSWORD)) };
  const r = await env.DB.prepare('SELECT * FROM admins WHERE name=? AND active=1').bind(name).first();
  if (!r || !env.ENC_KEY) return null;
  return { name, role: r.role, secret: await open(env, r.totp_enc, name), check: async p => same(await pbkdf2(p, unb64(r.pw_salt)), r.pw_hash) };
}
// A code works once only.
export async function useCode(env, limited, name, code) {
  const a = await account(env, name), step = a && await totp(a.secret, code);
  return !!step && !await limited(env, `code:${name}:${step}`, 1, 120);
}

export async function login(env, limited, req, body) {
  const name = String(body.name || 'owner').toLowerCase().slice(0, 32), a = await account(env, name);
  const password = String(body.password || '').slice(0, 200), code = String(body.code || '').replace(/\s/g, '').toUpperCase().slice(0, 16);
  if (!a || !await a.check(password)) return null;
  if (/^\d{6}$/.test(code)) { if (!await useCode(env, limited, name, code)) return null; }
  else {
    const used = await env.DB.prepare('DELETE FROM recovery WHERE user=? AND code_hash=? RETURNING user').bind(name, await sha(code)).first();
    if (!used) return null;
  }
  const token = b64(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?)').bind(await sha(token), name, now(), now(), (req.headers.get('user-agent') || '').slice(0, 120), req.cf?.country || '?').run();
  return { name, recovery: !/^\d{6}$/.test(code), cookie: `__Host-admin=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${LIFE}` };
}
export async function session(env, req) {
  const token = req.headers.get('cookie')?.match(/(?:^|; )__Host-admin=([^;]+)/)?.[1];
  if (!token) return null;
  const id = await sha(token), s = await env.DB.prepare('SELECT * FROM sessions WHERE id=?').bind(id).first();
  if (!s || now() - s.seen > IDLE || now() - s.created > LIFE) return null;
  const role = s.user === 'owner' ? 'super' : (await env.DB.prepare('SELECT role FROM admins WHERE name=? AND active=1').bind(s.user).first())?.role;
  if (!role) return null;
  await env.DB.prepare('UPDATE sessions SET seen=? WHERE id=?').bind(now(), id).run();
  return { id, name: s.user, role };
}
export const purgeSessions = env => env.DB.prepare('DELETE FROM sessions WHERE seen<? OR created<?').bind(now() - IDLE, now() - LIFE).run();

export async function security(env, me) {
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results);
  return {
    me: { name: me.name, role: me.role },
    sessions: (await q('SELECT id,user,created,seen,device,country FROM sessions WHERE (user=?1 OR ?2=1) AND seen>?3 AND created>?4 ORDER BY seen DESC', me.name, me.role === 'super' ? 1 : 0, now() - IDLE, now() - LIFE)).map(s => ({ ...s, current: s.id === me.id })),
    recoveryLeft: (await q('SELECT COUNT(*) n FROM recovery WHERE user=?', me.name))[0].n,
    admins: me.role === 'super' ? await q('SELECT name,role,created FROM admins WHERE active=1 ORDER BY name') : [],
  };
}
export async function newRecovery(env, name) {
  const codes = Array.from({ length: 10 }, () => random32(12));
  await env.DB.batch([env.DB.prepare('DELETE FROM recovery WHERE user=?').bind(name),
    ...await Promise.all(codes.map(async c => env.DB.prepare('INSERT INTO recovery VALUES(?,?)').bind(name, await sha(c))))]);
  return codes;
}
export async function addAdmin(env, body) {
  const name = String(body.name || '').toLowerCase(), password = String(body.password || '');
  if (!env.ENC_KEY) throw Error('Set the ENC_KEY secret first');
  if (!/^[a-z0-9_]{3,32}$/.test(name) || name === 'owner') throw Error('Name: 3-32 letters, numbers or _');
  if (password.length < 12 || password.length > 200) throw Error('Password needs 12 to 200 characters');
  if (!ROLES.includes(body.role)) throw Error('Unknown role');
  if (await env.DB.prepare('SELECT 1 FROM admins WHERE name=? AND active=1').bind(name).first()) throw Error('Name already exists');
  const salt = crypto.getRandomValues(new Uint8Array(16)), secret = random32(32);
  await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user=?').bind(name), env.DB.prepare('DELETE FROM recovery WHERE user=?').bind(name),
    env.DB.prepare('INSERT OR REPLACE INTO admins(name,role,pw_hash,pw_salt,totp_enc,active) VALUES(?,?,?,?,?,1)').bind(name, body.role, await pbkdf2(password, salt), b64(salt), await seal(env, secret, name))]);
  return { name, role: body.role, secret, uri: `otpauth://totp/ILovePDF:${name}?secret=${secret}&issuer=ILovePDF` };
}
export const removeAdmin = (env, name) => env.DB.batch([env.DB.prepare('UPDATE admins SET active=0 WHERE name=?').bind(name),
  env.DB.prepare('DELETE FROM sessions WHERE user=?').bind(name), env.DB.prepare('DELETE FROM recovery WHERE user=?').bind(name)]);
