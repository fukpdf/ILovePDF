// Administrator and role management. Every rule here is enforced on the server.
import { hashPassword, token } from './lib/crypto.js';
import { event } from './audit.js';
import { roles, covers, PERMISSIONS } from './rbac.js';
import { cleanName, cleanEmail } from './auth.js';

export const list = async env => (await env.DB.prepare('SELECT u.id,u.name,u.email,u.role,u.active,u.created,u.last_login,(m.secret IS NOT NULL) AS mfa FROM admin_users u LEFT JOIN admin_mfa m ON m.admin_id=u.id ORDER BY u.name').all()).results;
const temporary = () => token(15);
const superEmails = async env => (await env.DB.prepare("SELECT email FROM admin_users WHERE role='super_admin' AND active=1").all()).results.map(r => r.email);
// Kept inside SQL so two simultaneous requests cannot remove the last Super Admin.
const KEEP = "(role<>'super_admin' OR active=0 OR (SELECT COUNT(*) FROM admin_users WHERE role='super_admin' AND active=1)>1)";

export async function create(env, me, b) {
  const name = cleanName(b.name), email = cleanEmail(b.email), all = await roles(env);
  if (!covers(me, b.role, all)) throw Error('You cannot assign that role');
  if (await env.DB.prepare('SELECT 1 FROM admin_users WHERE name=? OR email=?').bind(name, email).first()) throw Error('Username or email already used');
  const password = temporary();
  await env.DB.batch([env.DB.prepare('INSERT INTO admin_users(id,name,email,password,role,must_change) VALUES(?,?,?,?,?,1)').bind(crypto.randomUUID(), name, email, await hashPassword(password), b.role),
    event(env, me, 'admin.created', { target: name, meta: { role: b.role } })]);
  for (const to of new Set([email, ...await superEmails(env)])) env.alert(to, 'Administrator account created: ' + name);
  return { name, password };
}
export async function change(env, me, b) {
  const u = await env.DB.prepare('SELECT * FROM admin_users WHERE id=?').bind(String(b.id)).first(), all = await roles(env);
  if (!u) throw Error('Not found');
  if (u.id === me.id) throw Error('Use your own profile for your account');
  if (!covers(me, u.role, all)) throw Error('You cannot manage this administrator');
  const drop = env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=?').bind(u.id);
  const note = (type, meta) => event(env, me, type, { target: u.name, meta });
  if (b.action === 'role' || b.action === 'active') {
    if (b.action === 'role' && !covers(me, b.role, all)) throw Error('You cannot assign that role');
    const demotes = b.action === 'role' ? b.role !== 'super_admin' : !b.active;
    const sql = b.action === 'role' ? 'role=?' : 'active=?';
    const done = await env.DB.prepare(`UPDATE admin_users SET ${sql}, updated=CURRENT_TIMESTAMP WHERE id=? ${demotes ? 'AND ' + KEEP : ''} RETURNING id`).bind(b.action === 'role' ? b.role : b.active ? 1 : 0, u.id).first();
    if (!done) throw Error('The last Super Admin cannot be removed');
    env.alert(u.email, b.action === 'role' ? 'Your role was changed' : b.active ? 'Your account was activated' : 'Your account was deactivated');
    await env.DB.batch([drop, note(b.action === 'role' ? 'admin.role_changed' : b.active ? 'admin.activated' : 'admin.deactivated', b.action === 'role' ? { from: u.role, to: b.role } : null)]);
    return {};
  }
  if (b.action === 'password') {
    const password = temporary();
    await env.DB.batch([env.DB.prepare('UPDATE admin_users SET password=?, must_change=1 WHERE id=?').bind(await hashPassword(password), u.id), drop, note('password.reset_by_admin')]);
    env.alert(u.email, 'Your password was reset by an administrator');
    return { name: u.name, password };
  }
  if (b.action === 'mfa') {
    await env.DB.batch([env.DB.prepare('DELETE FROM admin_mfa WHERE admin_id=?').bind(u.id), env.DB.prepare('DELETE FROM admin_recovery_codes WHERE admin_id=?').bind(u.id),
      env.DB.prepare('DELETE FROM admin_webauthn_credentials WHERE admin_id=?').bind(u.id), env.DB.prepare('DELETE FROM admin_devices WHERE admin_id=?').bind(u.id), drop, note('mfa.reset_by_admin')]);
    env.alert(u.email, 'Your two-step verification was reset by an administrator');
    return {};
  }
  if (b.action === 'sessions') { await env.DB.batch([drop, note('session.revoked_all')]); return {}; }
  throw Error('Unknown action');
}
function roleInput(me, b) {
  const label = String(b.label || '').trim().slice(0, 40), perms = [...new Set(b.permissions || [])].filter(p => PERMISSIONS.includes(p));
  if (label.length < 3 || !perms.length) throw Error('Give a name and at least one permission');
  if (!perms.every(p => me.perms.includes(p))) throw Error('You cannot grant a permission you do not have');
  return { label, perms };
}
export async function createRole(env, me, b) {
  const { label, perms } = roleInput(me, b), id = 'custom_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  if ((await roles(env))[id]) throw Error('Role already exists');
  await env.DB.batch([env.DB.prepare('INSERT INTO admin_roles VALUES(?,?,?)').bind(id, label, JSON.stringify(perms)), event(env, me, 'role.created', { target: id, meta: { permissions: perms } })]);
  return { id };
}
// Only custom roles can change. Built-in roles live in code.
async function customRole(env, me, id) {
  const all = await roles(env);
  if (!await env.DB.prepare('SELECT 1 FROM admin_roles WHERE id=?').bind(String(id)).first()) throw Error('Only custom roles can be changed');
  if (me.role === id) throw Error('You cannot change your own role');
  if (!covers(me, id, all)) throw Error('You cannot manage this role');
  return all[id];
}
export async function editRole(env, me, b) {
  const [, before] = await customRole(env, me, b.id), { label, perms } = roleInput(me, b);
  await env.DB.batch([env.DB.prepare('UPDATE admin_roles SET label=?, permissions=? WHERE id=?').bind(label, JSON.stringify(perms), b.id),
    event(env, me, 'role.updated', { target: b.id, meta: { before, after: perms } })]);
  return {};
}
export async function deleteRole(env, me, b) {
  await customRole(env, me, b.id);
  // One statement, so a role cannot be removed while someone holds it.
  const gone = await env.DB.prepare('DELETE FROM admin_roles WHERE id=?1 AND NOT EXISTS (SELECT 1 FROM admin_users WHERE role=?1) RETURNING id').bind(b.id).first();
  if (!gone) throw Error('Move its administrators to another role first');
  await event(env, me, 'role.deleted', { target: b.id }).run();
  return {};
}
