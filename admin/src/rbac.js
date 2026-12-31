// Permissions are "module.action". Deny by default.
export const PERMISSIONS = ['website.view','website.create','website.edit','website.publish','website.delete','tools.view','tools.configure','ads.configure','inbox.view','inbox.edit','ai.view','ai.configure','analytics.view','backup.view','backup.configure','users.view','users.manage','security.view','security.manage','secrets.manage','audit.view','settings.view','settings.configure','approvals.approve'];
const pick = (...p) => PERMISSIONS.filter(x => p.some(q => x === q || (q.endsWith('.*') && x.startsWith(q.slice(0, -1)))));
export const ROLES = {
  super_admin: ['Super Admin', PERMISSIONS],
  admin: ['Admin', pick('website.*','tools.*','ads.configure','inbox.*','analytics.view','users.*','security.view','audit.view','settings.*')],
  technical_admin: ['Technical Admin', pick('tools.*','backup.*','settings.*','audit.view','security.view')],
  security_admin: ['Security Admin', pick('security.*','audit.view','users.view')],
  content_manager: ['Content Manager', pick('website.*','inbox.view')],
  ai_manager: ['AI Manager', pick('ai.*')],
  seo_manager: ['SEO Manager', pick('website.view','website.edit','website.publish')],
  analytics_manager: ['Analytics Manager', pick('analytics.view')],
  support_staff: ['Support Staff', pick('inbox.*')],
};
export async function roles(env) {
  const custom = (await env.DB.prepare('SELECT id,label,permissions FROM admin_roles').all()).results;
  return { ...ROLES, ...Object.fromEntries(custom.map(r => [r.id, [r.label, JSON.parse(r.permissions).filter(p => PERMISSIONS.includes(p))]])) };
}
export const can = (me, permission) => me.perms.includes(permission);
// Nobody may grant, or act on, more than they hold themselves. Only a Super Admin touches Super Admin.
export const covers = (me, role, all) => !!all[role] && (me.role === 'super_admin' || (role !== 'super_admin' && all[role][1].every(p => me.perms.includes(p))));
