// All cryptography for the dashboard. Only standard primitives (node:crypto scrypt, WebCrypto AES-256-GCM).
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = buf => Buffer.from(buf).toString('base64url');
const unb64 = s => Buffer.from(s, 'base64url');
export const token = (n = 32) => b64(randomBytes(n));
export const sha = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const keyed = async (secret, data) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(data)));

// scrypt, OWASP parameter set N=2^15 r=8 p=3. Parameters are stored with each hash so they can be raised later.
const derive = (pw, salt, N, r, p) => new Promise((ok, no) => scrypt(pw, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
// In the Worker these run in a Durable Object (see heavy.js). Node tests run them directly.
let remote = null;
export const useRemoteHashing = fn => { remote = fn; };
export const hashPassword = pw => remote ? remote({ op: 'hash', password: pw }) : hashLocal(pw);
export const verifyPassword = (pw, stored) => remote ? remote({ op: 'check', password: pw, stored }) : verifyLocal(pw, stored);
export async function hashLocal(pw) {
  const salt = randomBytes(16);
  return `scrypt$32768$8$3$${b64(salt)}$${b64(await derive(pw, salt, 32768, 8, 3))}`;
}
export async function verifyLocal(pw, stored) {
  const [, N, r, p, salt, hash] = stored.split('$');
  return timingSafeEqual(await derive(pw, unb64(salt), +N, +r, +p), unb64(hash));
}

// Envelope encryption: a random data key per record, wrapped by a versioned master key (Worker secret KEK_<n>).
async function master(env, version) {
  const raw = env['KEK_' + version] && unb64(env['KEK_' + version]);
  if (!raw || raw.length !== 32) throw Error('Encryption is not configured (KEK_' + version + ')');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const gcm = (iv, aad) => ({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) });
export async function seal(env, plain, context) {
  const v = env.KEK_VERSION || '1', dek = randomBytes(32), iv = randomBytes(12), wiv = randomBytes(12);
  const key = await crypto.subtle.importKey('raw', dek, 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt(gcm(iv, context), key, enc.encode(plain));
  const wrapped = await crypto.subtle.encrypt(gcm(wiv, context), await master(env, v), dek);
  return [v, b64(wiv), b64(wrapped), b64(iv), b64(data)].join('.');
}
async function unwrap(env, sealed, context) {
  const [v, wiv, wrapped, iv, data] = sealed.split('.');
  return { v, iv, data, dek: await crypto.subtle.decrypt(gcm(unb64(wiv), context), await master(env, v), unb64(wrapped)) };
}
export async function open(env, sealed, context) {
  const { dek, iv, data } = await unwrap(env, sealed, context);
  const key = await crypto.subtle.importKey('raw', dek, 'AES-GCM', false, ['decrypt']);
  return dec.decode(await crypto.subtle.decrypt(gcm(unb64(iv), context), key, unb64(data)));
}
// Key rotation rewraps the data key only; the data is not re-encrypted.
export async function rewrap(env, sealed, context) {
  const { dek, iv, data } = await unwrap(env, sealed, context), v = env.KEK_VERSION || '1', wiv = randomBytes(12);
  return [v, b64(wiv), b64(await crypto.subtle.encrypt(gcm(wiv, context), await master(env, v), dek)), iv, data].join('.');
}
