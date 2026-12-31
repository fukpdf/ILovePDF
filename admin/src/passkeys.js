// Passkeys are a second factor after the password. The authenticator app stays as the fallback.
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { b64 } from './lib/crypto.js';
import { event } from './audit.js';

const now = () => Math.floor(Date.now() / 1000);
const rp = req => { const u = new URL(req.url); return { rpID: u.hostname, origin: u.origin }; };
export const list = async (env, adminId) => (await env.DB.prepare('SELECT credential_id AS id,label,created,transports FROM admin_webauthn_credentials WHERE admin_id=? ORDER BY created').bind(adminId).all()).results;
const remember = (env, me, purpose, challenge) => env.DB.prepare('INSERT INTO admin_webauthn_challenges VALUES(?1,?2,?3,?4) ON CONFLICT(session_id,purpose) DO UPDATE SET challenge=?3,expires=?4').bind(me.sid, purpose, challenge, now() + 300).run();
// Deleted as it is read, so a challenge works once.
const take = async (env, me, purpose) => (await env.DB.prepare('DELETE FROM admin_webauthn_challenges WHERE session_id=? AND purpose=? AND expires>? RETURNING challenge').bind(me.sid, purpose, now()).first())?.challenge;
const descriptors = keys => keys.map(k => ({ id: k.id, transports: JSON.parse(k.transports || '[]') }));

export async function registerOptions(env, req, me) {
  const options = await generateRegistrationOptions({ rpName: 'ILovePDF Admin', rpID: rp(req).rpID, userName: me.name, userID: new TextEncoder().encode(me.id),
    excludeCredentials: descriptors(await list(env, me.id)), authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' } });
  await remember(env, me, 'register', options.challenge);
  return options;
}
export async function register(env, req, me, response, label) {
  const expectedChallenge = await take(env, me, 'register'), { rpID, origin } = rp(req);
  if (!expectedChallenge) throw Error('The request expired. Try again.');
  let v;
  try { v = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
  catch (e) { console.error(e.message); }
  if (!v?.verified) throw Error('The passkey could not be verified');
  const c = v.registrationInfo.credential;
  await env.DB.batch([env.DB.prepare('INSERT INTO admin_webauthn_credentials(credential_id,admin_id,public_key,sign_count,transports,label) VALUES(?,?,?,?,?,?)')
    .bind(c.id, me.id, b64(c.publicKey), c.counter, JSON.stringify(c.transports || []), String(label || 'Passkey').trim().slice(0, 40) || 'Passkey'),
    event(env, me, 'passkey.added', { target: me.name })]);
}
export async function loginOptions(env, req, me) {
  const options = await generateAuthenticationOptions({ rpID: rp(req).rpID, allowCredentials: descriptors(await list(env, me.id)), userVerification: 'required' });
  await remember(env, me, 'login', options.challenge);
  return options;
}
export async function verifyLogin(env, req, me, response) {
  const expectedChallenge = await take(env, me, 'login'), { rpID, origin } = rp(req);
  const k = await env.DB.prepare('SELECT * FROM admin_webauthn_credentials WHERE credential_id=? AND admin_id=?').bind(String(response?.id), me.id).first();
  if (!expectedChallenge || !k) return false;
  try {
    const v = await verifyAuthenticationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: k.credential_id, publicKey: new Uint8Array(Buffer.from(k.public_key, 'base64url')), counter: k.sign_count } });
    if (!v.verified) return false;
    await env.DB.prepare('UPDATE admin_webauthn_credentials SET sign_count=? WHERE credential_id=?').bind(v.authenticationInfo.newCounter, k.credential_id).run();
    return true;
  } catch (e) { console.error(e.message); return false; }
}
