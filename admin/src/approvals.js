// Two-person approval for anything that touches a Super Admin. The stored request is exactly what runs.
import * as policies from './policies.js';
import * as admins from './admins.js';
import { event } from './audit.js';
import { roles } from './rbac.js';
import { getSettings } from './settings.js';
import { cleanName, cleanEmail } from './auth.js';

const now = () => Math.floor(Date.now() / 1000);
const supers = async env => (await env.DB.prepare("SELECT id,email FROM admin_users WHERE role='super_admin' AND active=1").all()).results;
const target = (env, id) => env.DB.prepare('SELECT id,name,role,active FROM admin_users WHERE id=?').bind(String(id)).first();

// Returns null when the change may run now, otherwise files a request.
export async function gate(env, me, kind, b) {
  if (!(await getSettings(env)).dualApproval) return null;
  let payload, summary, snapshot = null;
  if (kind === 'policy') { payload = { on: false }; summary = 'Turn two-person approval OFF'; }
  else if (kind === 'policies') {
    payload = b; summary = 'Loosen security policy: ' + Object.entries(b).map(([k, v]) => `${k} ${v}`).join(', ');
    snapshot = JSON.stringify(await policies.active(env));
  }
  else if (kind === 'create') {
    if (b.role !== 'super_admin') return null;
    payload = { name: cleanName(b.name), email: cleanEmail(b.email), role: b.role };
    summary = `Create Super Admin ${payload.name} (${payload.email})`;
  } else {
    const u = await target(env, b.id);
    if (!u || b.action === 'sessions' || (u.role !== 'super_admin' && b.role !== 'super_admin')) return null;
    if (u.id === me.id || me.role !== 'super_admin') return null; // admins.change refuses these
    const text = { role: `Change role from ${u.role} to ${b.role}`, active: b.active ? 'Activate' : 'Deactivate', password: 'Reset password', mfa: 'Reset two-step verification' }[b.action];
    if (!text) return null;
    payload = { id: u.id, action: b.action, ...(b.action === 'role' ? { role: String(b.role) } : {}), ...(b.action === 'active' ? { active: !!b.active } : {}) };
    summary = `${text}: ${u.name}`; snapshot = `${u.role}:${u.active}`;
  }
  const json = JSON.stringify(payload);
  if (await env.DB.prepare("SELECT 1 FROM admin_approvals WHERE kind=? AND payload=? AND status='pending' AND expires>?").bind(kind, json, now()).first()) throw Error('The same request is already waiting for approval');
  await env.DB.batch([env.DB.prepare('INSERT INTO admin_approvals(id,requester_id,requester,kind,payload,summary,snapshot,created,expires) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), me.id, me.name, kind, json, summary, snapshot, now(), now() + (await getSettings(env)).approvalHours * 3600),
    event(env, me, 'approval.requested', { target: summary, meta: payload })]);
  for (const s of await supers(env)) if (s.id !== me.id) env.alert(s.email, 'Approval needed: ' + summary);
  return { pending: true };
}

export async function list(env, me) {
  const rows = (await env.DB.prepare('SELECT * FROM admin_approvals ORDER BY created DESC LIMIT 50').all()).results;
  return { on: !!(await getSettings(env)).dualApproval, superAdmins: (await supers(env)).length,
    requests: rows.map(r => ({ id: r.id, requester: r.requester, mine: r.requester_id === me.id, summary: r.summary, payload: JSON.parse(r.payload), created: r.created, expires: r.expires,
      status: r.status === 'pending' && r.expires <= now() ? 'expired' : r.status, decider: r.decider, reason: r.reason })) };
}

const setPolicy = (env, me, on) => env.DB.batch([env.DB.prepare("INSERT INTO admin_settings VALUES('dualApproval',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(JSON.stringify(on)),
  event(env, me, 'policy.dual_approval', { meta: { on } })]);
export async function policy(env, me, on) {
  if (me.role !== 'super_admin') throw Error('Only a Super Admin can change this');
  if (on) {
    if ((await supers(env)).length < 2) throw Error('Add a second Super Admin first');
    await setPolicy(env, me, true);
    return {};
  }
  return await gate(env, me, 'policy', {}) || {};
}

// Tightening applies at once. Loosening needs a second Super Admin when two-person approval is on.
export async function savePolicies(env, me, body) {
  if (me.role !== 'super_admin') throw Error('Only a Super Admin can change policies');
  const values = policies.clean(body), before = await policies.active(env);
  if (policies.loosens(before, values)) { const waiting = await gate(env, me, 'policies', values); if (waiting) return waiting; }
  await policies.apply(env, me, values);
  return {};
}

export async function decide(env, me, b) {
  if (me.role !== 'super_admin') throw Error('Only a Super Admin can decide');
  const r = await env.DB.prepare('SELECT * FROM admin_approvals WHERE id=?').bind(String(b.id)).first();
  if (!r) throw Error('Not found');
  const approve = b.approve === true;
  if (approve && r.requester_id === me.id) throw Error('You cannot approve your own request');
  // Claimed in one statement, so it can be decided only once.
  const claimed = await env.DB.prepare("UPDATE admin_approvals SET status=?, decider=?, reason=?, decided=? WHERE id=? AND status='pending' AND expires>? RETURNING id")
    .bind(approve ? 'approved' : 'rejected', me.name, String(b.reason || '').slice(0, 200), now(), r.id, now()).first();
  if (!claimed) throw Error('This request was already decided or has expired');
  const asker = await env.DB.prepare('SELECT id,name,email,role,active FROM admin_users WHERE id=?').bind(r.requester_id).first();
  await event(env, me, approve ? 'approval.approved' : 'approval.rejected', { target: r.summary }).run();
  if (asker) env.alert(asker.email, `Request ${approve ? 'approved' : 'rejected'}: ${r.summary}`);
  if (!approve) return {};
  try {
    const p = JSON.parse(r.payload), u = p.id && await target(env, p.id);
    if (!asker?.active || asker.role !== 'super_admin' || (r.snapshot && r.snapshot !== (r.kind === 'policies' ? JSON.stringify(await policies.active(env)) : `${u?.role}:${u?.active}`))) throw Error('Things changed since this was requested. Make a new request.');
    const as = { ...asker, perms: (await roles(env)).super_admin[1] };
    if (r.kind === 'policy') { await setPolicy(env, me, false); return {}; }
    if (r.kind === 'policies') { await policies.apply(env, me, policies.clean(p)); return {}; }
    return await (r.kind === 'create' ? admins.create : admins.change)(env, as, p);
  } catch (e) {
    await env.DB.prepare("UPDATE admin_approvals SET status='failed' WHERE id=?").bind(r.id).run();
    throw e;
  }
}
