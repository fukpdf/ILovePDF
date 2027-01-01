// In-dashboard history of the security alerts sent to each administrator.
export const add = (env, email, title) => env.DB.prepare('INSERT INTO admin_notifications(admin_id,title) SELECT id,? FROM admin_users WHERE email=?').bind(title.slice(0, 200), email).run();
export const list = async (env, adminId) => (await env.DB.prepare('SELECT id,ts,title,seen FROM admin_notifications WHERE admin_id=? ORDER BY id DESC LIMIT 50').bind(adminId).all()).results;
export const markRead = (env, adminId) => env.DB.prepare('UPDATE admin_notifications SET seen=1 WHERE admin_id=?').bind(adminId).run();
