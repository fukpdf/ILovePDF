// Growing wait after repeated wrong passwords, per account and address together, so it cannot lock the owner out everywhere.
const now = () => Math.floor(Date.now() / 1000);
export const waiting = async (env, key) => Math.max(0, ((await env.DB.prepare('SELECT until FROM admin_login_delays WHERE key=?').bind(key).first())?.until || 0) - now());
export async function failed(env, key) {
  const { fails } = await env.DB.prepare('INSERT INTO admin_login_delays VALUES(?1,1,0,?2) ON CONFLICT(key) DO UPDATE SET fails=CASE WHEN seen<?2-3600 THEN 1 ELSE fails+1 END, seen=?2 RETURNING fails').bind(key, now()).first();
  if (fails >= 5) await env.DB.prepare('UPDATE admin_login_delays SET until=? WHERE key=?').bind(now() + Math.min(300, 5 * 2 ** (fails - 4)), key).run();
  return fails;
}
export const clear = (env, key) => env.DB.prepare('DELETE FROM admin_login_delays WHERE key=?').bind(key).run();
