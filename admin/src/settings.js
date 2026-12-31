// Private dashboard settings. Kept apart from the public `settings` table, which visitors can read.
export const DEFAULTS = { brand: 'ILovePDF Admin', theme: 'system', language: 'en', timezone: 'Asia/Karachi', dateFormat: 'medium', notify: true, idleMinutes: 30, lifetimeHours: 8, loginAttempts: 10, approvalHours: 24 };
export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key,value FROM admin_settings').all();
  return { ...DEFAULTS, ...Object.fromEntries(results.map(r => [r.key, JSON.parse(r.value)])) };
}
export function cleanSettings(v) {
  const int = (x, min, max) => { x = Number(x); if (!Number.isInteger(x) || x < min || x > max) throw Error(`Enter a number from ${min} to ${max}`); return x; };
  const one = (x, list) => { if (!list.includes(x)) throw Error('Unknown choice'); return x; };
  try { new Intl.DateTimeFormat('en', { timeZone: String(v.timezone) }); } catch { throw Error('Unknown timezone'); }
  return { brand: String(v.brand || DEFAULTS.brand).slice(0, 40), theme: one(v.theme, ['system', 'light', 'dark']), language: one(v.language, ['en']), timezone: String(v.timezone),
    dateFormat: one(v.dateFormat, ['short', 'medium', 'long']), notify: v.notify === true, idleMinutes: int(v.idleMinutes, 5, 120), lifetimeHours: int(v.lifetimeHours, 1, 24) };
}
