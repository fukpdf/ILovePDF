// Central store for integration credentials (AI, email, payment...). No route returns a value.
import { seal, open, rewrap } from './crypto.js';
export const mask = last4 => '••••••••' + last4;
export async function putSecret(env, name, value) {
  if (!/^[a-z0-9_.-]{2,60}$/.test(name) || value.length < 8) throw Error('Bad secret');
  await env.DB.prepare('INSERT INTO admin_secrets(name,sealed,last4) VALUES(?1,?2,?3) ON CONFLICT(name) DO UPDATE SET sealed=?2,last4=?3,updated=CURRENT_TIMESTAMP')
    .bind(name, await seal(env, value, 'secret:' + name), value.slice(-4)).run();
}
// Server-side use only, by a module that has already checked permission.
export async function useSecret(env, name) {
  const r = await env.DB.prepare('SELECT sealed FROM admin_secrets WHERE name=?').bind(name).first();
  return r && open(env, r.sealed, 'secret:' + name);
}
export const listSecrets = async env => (await env.DB.prepare('SELECT name,last4,updated FROM admin_secrets ORDER BY name').all()).results.map(r => ({ name: r.name, value: mask(r.last4), updated: r.updated }));
export const deleteSecret = (env, name) => env.DB.prepare('DELETE FROM admin_secrets WHERE name=?').bind(name).run();
export async function rotateSecrets(env) {
  for (const r of (await env.DB.prepare('SELECT name,sealed FROM admin_secrets').all()).results)
    await env.DB.prepare('UPDATE admin_secrets SET sealed=? WHERE name=?').bind(await rewrap(env, r.sealed, 'secret:' + r.name), r.name).run();
}
