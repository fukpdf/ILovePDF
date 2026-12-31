// Sign-in stages: password -> mfa | enroll -> ack -> password (forced change) -> full.
import { Secret, TOTP } from 'otpauth';
import qrcode from 'qrcode-generator';
import { hashPassword, verifyPassword, seal, open, sha, token, keyed } from './lib/crypto.js';
import { event } from './audit.js';
import { roles } from './rbac.js';
import { getSettings } from './settings.js';
import * as devices from './devices.js';
import * as passkeys from './passkeys.js';

const now = () => Math.floor(Date.now() / 1000);
export const COOKIE_CLEAR = '__Host-admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
export function checkPassword(pw, name) {
  if (typeof pw !== 'string' || pw.length < 12 || pw.length > 128) throw Error('Password needs 12 to 128 characters');
  if (pw.toLowerCase().includes(name.toLowerCase()) || /^(.)\1+$/.test(pw) || /password123|123456789|qwertyuiop/i.test(pw)) throw Error('Choose a password that is harder to guess');
  return pw;
}
export const cleanName = n => { n = String(n || '').trim().toLowerCase(); if (!/^[a-z0-9_.-]{3,32}$/.test(n)) throw Error('Username: 3-32 letters, numbers, . _ -'); return n; };
export const cleanEmail = e => { e = String(e || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 120) throw Error('Enter a valid email'); return e; };

// Creates the session and its audit entry together, replacing the old session (no fixation).
async function start(env, req, user, stage, old, extra = [], device = null) {
  const value = token(), cfg = await getSettings(env), sid = await sha(value);
  const deviceId = device?.id ?? await devices.current(req, user.id);
  await env.DB.batch([
    ...(old ? [env.DB.prepare('DELETE FROM admin_sessions WHERE id=?').bind(old)] : []),
    // Extra statements run first: some delete other sessions and must not remove the new one.
    ...extra,
    env.DB.prepare('INSERT INTO admin_sessions(id,admin_id,stage,created,seen,device,country) VALUES(?,?,?,?,?,?,?)')
      .bind(sid, user.id, stage, now(), now(), (req.headers.get('user-agent') || '').slice(0, 160), req.cf?.country || '?'),
    ...(device ? [device.statement] : []),
    ...(deviceId ? [env.DB.prepare('INSERT INTO admin_session_devices VALUES(?,?)').bind(sid, deviceId)] : [])]);
  const cookie = `__Host-admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${cfg.lifetimeHours * 3600}`;
  return { stage, cookie: device ? [cookie, device.cookie] : cookie };
}
export async function session(env, req) {
  const value = req.headers.get('cookie')?.match(/(?:^|; )__Host-admin=([^;]+)/)?.[1];
  if (!value) return null;
  const id = await sha(value);
  const r = await env.DB.prepare('SELECT s.*, u.name, u.email, u.role, u.must_change FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.id=? AND u.active=1').bind(id).first();
  const cfg = r && await getSettings(env);
  if (!r || now() - r.created > cfg.lifetimeHours * 3600 || now() - r.seen > (r.stage === 'full' ? cfg.idleMinutes : 10) * 60) return null;
  await env.DB.prepare('UPDATE admin_sessions SET seen=? WHERE id=?').bind(now(), id).run();
  return { sid: id, id: r.admin_id, name: r.name, email: r.email, role: r.role, stage: r.stage, mustChange: !!r.must_change, elevated: r.elevated > now(), perms: (await roles(env))[r.role]?.[1] || [] };
}

let dummy;
export async function passwordLogin(env, req, login, password) {
  const user = await env.DB.prepare('SELECT u.*, m.admin_id AS mfa FROM admin_users u LEFT JOIN admin_mfa m ON m.admin_id=u.id AND m.secret IS NOT NULL WHERE (u.name=?1 OR u.email=?1) AND u.active=1').bind(login).first();
  // Same work for unknown accounts, so timing does not reveal them.
  const ok = await verifyPassword(password, user?.password || (dummy ||= await hashPassword(token())));
  if (!user || !ok) { await event(env, user, 'login.failed', { result: 'fail' }).run(); return null; }
  return start(env, req, user, user.mfa ? 'mfa' : 'enroll', null, [event(env, user, 'login.password_ok')]);
}

// One-time: the step must be newer than the last accepted one.
export async function useTotp(env, adminId, code) {
  const r = await env.DB.prepare('SELECT secret FROM admin_mfa WHERE admin_id=?').bind(adminId).first();
  if (!r?.secret || !/^\d{6}$/.test(code)) return false;
  const delta = new TOTP({ secret: Secret.fromBase32(await open(env, r.secret, 'totp:' + adminId)) }).validate({ token: code, window: 1 });
  if (delta === null) return false;
  return !!await env.DB.prepare('UPDATE admin_mfa SET last_step=?1 WHERE admin_id=?2 AND last_step<?1 RETURNING 1').bind(Math.floor(now() / 30) + delta, adminId).first();
}
const useRecovery = async (env, adminId, code) => !!await env.DB.prepare('DELETE FROM admin_recovery_codes WHERE admin_id=? AND code_hash=? RETURNING 1')
  .bind(adminId, await keyed('recovery', code.replace(/[\s-]/g, '').toUpperCase())).first();
const next = me => me.mustChange ? 'password' : 'full';

// Called once the second factor has passed.
async function signedIn(env, req, me, stage, type, extra = [], meta = null) {
  const device = await devices.recognise(env, req, me.id);
  const result = await start(env, req, me, stage, me.sid, [event(env, me, type, { target: me.name, meta }),
    ...(device.known ? [] : [event(env, me, 'device.new', { target: me.name })]), ...extra], device);
  if (!device.known) env.alert(me.email, 'Sign-in from a new device');
  return result;
}
const stamp = (env, me) => env.DB.prepare('UPDATE admin_users SET last_login=CURRENT_TIMESTAMP WHERE id=?').bind(me.id);
export async function mfaLogin(env, req, me, code) {
  const recovery = !/^\d{6}$/.test(code);
  if (!(recovery ? await useRecovery(env, me.id, code) : await useTotp(env, me.id, code))) { await event(env, me, 'login.mfa_failed', { result: 'fail' }).run(); return null; }
  if (recovery) env.alert(me.email, 'A recovery code was used to sign in');
  return signedIn(env, req, me, next(me), recovery ? 'login.recovery_code_used' : 'login.success', [stamp(env, me)]);
}
export async function passkeyLogin(env, req, me, response) {
  if (!await passkeys.verifyLogin(env, req, me, response)) { await event(env, me, 'login.passkey_failed', { result: 'fail' }).run(); return null; }
  return signedIn(env, req, me, next(me), 'login.passkey', [stamp(env, me)]);
}
export async function enrollStart(env, me) {
  const secret = new Secret({ size: 20 }), uri = new TOTP({ issuer: 'ILovePDF Admin', label: me.name, secret }).toString();
  // The pending secret does not replace a working one until a code is verified.
  await env.DB.prepare('INSERT INTO admin_mfa(admin_id,pending) VALUES(?1,?2) ON CONFLICT(admin_id) DO UPDATE SET pending=?2').bind(me.id, await seal(env, secret.base32, 'totp:' + me.id)).run();
  const qr = qrcode(0, 'M'); qr.addData(uri); qr.make();
  return { qr: qr.createDataURL(5, 8), key: secret.base32 };
}
export async function recoveryCodes(env, me, extra = []) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = Array.from({ length: 10 }, () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => abc[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-'));
  await env.DB.batch([env.DB.prepare('DELETE FROM admin_recovery_codes WHERE admin_id=?').bind(me.id),
    ...await Promise.all(codes.map(async c => env.DB.prepare('INSERT INTO admin_recovery_codes VALUES(?,?)').bind(me.id, await keyed('recovery', c.replace(/-/g, ''))))),
    event(env, me, 'mfa.recovery_codes_generated', { target: me.name }), ...extra]);
  return codes;
}
export async function enrollVerify(env, req, me, code) {
  const r = await env.DB.prepare('SELECT pending FROM admin_mfa WHERE admin_id=?').bind(me.id).first();
  if (!r?.pending || !/^\d{6}$/.test(code)) return null;
  const delta = new TOTP({ secret: Secret.fromBase32(await open(env, r.pending, 'totp:' + me.id)) }).validate({ token: code, window: 1 });
  if (delta === null) { await event(env, me, 'mfa.enroll_failed', { result: 'fail' }).run(); return null; }
  const codes = await recoveryCodes(env, me, [
    env.DB.prepare('UPDATE admin_mfa SET secret=pending, pending=NULL, last_step=?, enabled_at=CURRENT_TIMESTAMP WHERE admin_id=?').bind(Math.floor(now() / 30) + delta, me.id),
    env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND id<>?').bind(me.id, me.sid),
    event(env, me, 'mfa.enabled', { target: me.name })]);
  env.alert(me.email, 'Two-step verification was set up');
  return { codes, ...await start(env, req, me, 'ack', me.sid) };
}
export const acknowledge = (env, req, me) => signedIn(env, req, me, next(me), 'login.success', [], { after: 'mfa enrolment' });

export async function stepUp(env, me, password, code) {
  const u = await env.DB.prepare('SELECT password FROM admin_users WHERE id=?').bind(me.id).first();
  const ok = await verifyPassword(password, u.password) && await useTotp(env, me.id, code);
  await env.DB.batch([...(ok ? [env.DB.prepare('UPDATE admin_sessions SET elevated=? WHERE id=?').bind(now() + 300, me.sid)] : []), event(env, me, 'auth.reverify', { result: ok ? 'ok' : 'fail' })]);
  return ok;
}
export async function changePassword(env, req, me, current, fresh) {
  const u = await env.DB.prepare('SELECT password FROM admin_users WHERE id=?').bind(me.id).first();
  if (!await verifyPassword(String(current), u.password)) throw Error('Current password is wrong');
  checkPassword(fresh, me.name);
  if (fresh === current) throw Error('Use a different password');
  const hash = await hashPassword(fresh);
  env.alert(me.email, 'Your password was changed');
  return start(env, req, me, 'full', me.sid, [env.DB.prepare('UPDATE admin_users SET password=?, must_change=0, updated=CURRENT_TIMESTAMP WHERE id=?').bind(hash, me.id),
    env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND id<>?').bind(me.id, me.sid), event(env, me, 'password.changed', { target: me.name })]);
}
export async function purgeSessions(env) {
  const cfg = await getSettings(env);
  await env.DB.prepare('DELETE FROM admin_sessions WHERE seen<? OR created<?').bind(now() - cfg.idleMinutes * 60, now() - cfg.lifetimeHours * 3600).run();
}
