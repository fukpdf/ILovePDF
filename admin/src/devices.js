// Browsers that have completed two-step verification. Recognition only: it never skips a sign-in step.
import { sha, token } from './lib/crypto.js';

const NAME = '__Host-admin-device';
const read = req => req.headers.get('cookie')?.match(/(?:^|; )__Host-admin-device=([^;]+)/)?.[1];
export const current = async (req, adminId) => { const v = read(req); return v ? sha(adminId + ':' + v) : null; };

export async function recognise(env, req, adminId) {
  const value = read(req) || token(), id = await sha(adminId + ':' + value);
  const known = !!await env.DB.prepare('SELECT 1 FROM admin_devices WHERE id=? AND admin_id=?').bind(id, adminId).first();
  return {
    id, known,
    statement: env.DB.prepare('INSERT INTO admin_devices(id,admin_id,label,country) VALUES(?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET last_seen=CURRENT_TIMESTAMP, country=?4')
      .bind(id, adminId, (req.headers.get('user-agent') || 'Unknown browser').slice(0, 160), req.cf?.country || '?'),
    cookie: `${NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000`
  };
}
export const list = async (env, adminId, here) => (await env.DB.prepare('SELECT id,label,country,created,last_seen FROM admin_devices WHERE admin_id=? ORDER BY last_seen DESC').bind(adminId).all())
  .results.map(d => ({ ...d, current: d.id === here }));
// Removing a device also ends the sessions opened from it.
export const remove = (env, adminId, id) => [
  env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=?1 AND id IN (SELECT session_id FROM admin_session_devices WHERE device_id=?2)').bind(adminId, id),
  env.DB.prepare('DELETE FROM admin_devices WHERE id=?1 AND admin_id=?2').bind(id, adminId)];
