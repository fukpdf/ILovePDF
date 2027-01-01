// Security policies: fixed safe ranges, every change kept as a revision.
import { getSettings } from './settings.js';
import { event } from './audit.js';

// key: [label, min, max, what it affects]
export const RULES = {
  idleMinutes: ['Sign out after idle minutes', 5, 120, 'Longer means an unattended screen stays signed in longer.'],
  lifetimeHours: ['Longest session (hours)', 1, 24, 'Everyone signs in again after this time.'],
  loginAttempts: ['Sign-in attempts per 15 minutes', 5, 10, 'Higher allows more password guesses.'],
  approvalHours: ['Approval request expires after (hours)', 1, 72, 'Longer means old requests can still be approved.'] };

export function clean(v) {
  return Object.fromEntries(Object.entries(RULES).map(([k, [label, min, max]]) => {
    const n = Number(v?.[k]);
    if (!Number.isInteger(n) || n < min || n > max) throw Error(`${label}: enter ${min} to ${max}`);
    return [k, n];
  }));
}
export const active = async env => { const s = await getSettings(env); return Object.fromEntries(Object.keys(RULES).map(k => [k, s[k]])); };
// In every rule a bigger number is the looser one.
export const loosens = (before, after) => Object.keys(RULES).some(k => after[k] > before[k]);

export async function apply(env, me, values) {
  const before = await active(env);
  const revision = (actor, v) => env.DB.prepare('INSERT INTO admin_policy_revisions(actor,data) VALUES(?,?)').bind(actor, JSON.stringify(v));
  const empty = !await env.DB.prepare('SELECT 1 FROM admin_policy_revisions LIMIT 1').first();
  await env.DB.batch([...(empty ? [revision('before first change', before)] : []), revision(me.name, values),
    ...Object.entries(values).map(([k, v]) => env.DB.prepare('INSERT INTO admin_settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(k, JSON.stringify(v))),
    event(env, me, 'policy.changed', { meta: { before, after: values } })]);
}
export const history = async env => (await env.DB.prepare('SELECT id,ts,actor,data FROM admin_policy_revisions ORDER BY id DESC LIMIT 20').all()).results.map(r => ({ id: r.id, ts: r.ts, actor: r.actor, values: JSON.parse(r.data) }));
