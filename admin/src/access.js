// Sign-in by Cloudflare Access: the Worker checks the signed token itself, so a missing
// or misconfigured Access application fails closed instead of opening the panel.
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(bytes(s)));
export const accessOn = env => !!(env.ACCESS_TEAM && env.ACCESS_AUD);
const origin = env => env.ACCESS_TEAM.startsWith('http') ? env.ACCESS_TEAM : 'https://' + env.ACCESS_TEAM;
let cache = { at: 0, url: '', keys: [] };
async function keys(env, kid) {
  const url = origin(env) + '/cdn-cgi/access/certs', age = Date.now() - cache.at;
  // Refresh hourly, or at most once a minute for an unknown key id (rotation).
  if (cache.url !== url || age > 3600000 || (age > 60000 && !cache.keys.some(k => k.kid === kid)))
    cache = { at: Date.now(), url, keys: (await (await fetch(url)).json()).keys || [] };
  return cache.keys.find(k => k.kid === kid);
}
export async function verifyAccess(env, token) {
  try {
    const [h, p, s, more] = String(token || '').split('.');
    if (!s || more !== undefined) return null;
    const head = json(h), claim = json(p), now = Math.floor(Date.now() / 1000);
    if (head.alg !== 'RS256' || claim.iss !== origin(env) || ![claim.aud].flat().includes(env.ACCESS_AUD)) return null;
    if (!(claim.exp > now) || (claim.nbf && claim.nbf > now + 60) || typeof claim.email !== 'string') return null;
    const jwk = await keys(env, head.kid);
    if (!jwk) return null;
    const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, alg, false, ['verify']);
    return await crypto.subtle.verify(alg, key, bytes(s), new TextEncoder().encode(h + '.' + p)) ? claim : null;
  } catch { return null; }
}
