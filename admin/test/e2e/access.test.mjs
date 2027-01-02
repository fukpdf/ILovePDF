import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { startServer } from './harness.mjs';

const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const good = pair(), bad = pair(), team = 'http://127.0.0.1:8899', aud = 'test-aud';
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(claim = {}, key = good.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const data = b64({ alg: 'RS256', kid: 'k1' }) + '.' + b64({ iss: team, aud: [aud], email: 'boss@example.test', iat: now, exp: now + 600, ...claim });
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), key).toString('base64url');
}
test('Cloudflare Access sign-in', async t => {
  const certs = createServer((q, r) => r.end(JSON.stringify({ keys: [{ ...good.publicKey.export({ format: 'jwk' }), kid: 'k1' }] })));
  await new Promise(ok => certs.listen(8899, ok));
  const s = await startServer(8897, { ACCESS_TEAM: team, ACCESS_AUD: aud });
  t.after(() => { s.stop(); certs.close(); });
  s.sql("INSERT INTO admin_users(id,name,email,password,role) VALUES('1','boss','boss@example.test','x','super_admin')");
  const call = async (path, token, method = 'GET', body) => {
    const r = await fetch(s.url + '/admin/api/' + path, { method, body: body && JSON.stringify(body), headers: { origin: s.url, ...(token && { 'cf-access-jwt-assertion': token }) } });
    return { status: r.status, ...await r.json() };
  };
  assert.equal((await call('me')).status, 401);
  assert.equal((await call('me', jwt({}, bad.privateKey))).status, 401);
  assert.equal((await call('me', jwt({ aud: ['other'] }))).status, 401);
  assert.equal((await call('me', jwt({ exp: 1 }))).status, 401);
  assert.equal((await call('me', jwt({ email: 'x@example.test' }))).status, 403);
  const me = await call('me', jwt());
  assert.equal(me.role, 'super_admin'); assert.equal(me.access, true);
  for (const p of ['login', 'bootstrap', 'password', 'stepup', 'mfa']) assert.equal((await call(p, jwt(), 'POST', {})).status, 404);
  assert.equal((await call('state', jwt())).status, 200);
  assert.equal((await call('security', jwt())).status, 200);
  const page = title => call('page', jwt(), 'PUT', { path: '/merge-pdf', value: { title }, publish: true });
  await page('one'); await page('two');
  const { revisions } = await call('state', jwt());
  assert.deepEqual(revisions.map(r => JSON.parse(r.data).title), ['two', 'one']);
  assert.throws(() => s.sql('DELETE FROM content_revisions'));
  const old = jwt({ iat: Math.floor(Date.now() / 1000) - 3600 });
  assert.equal((await call('users', old, 'POST', { name: 'helper', email: 'h@example.test', role: 'content_manager' })).stepup, true);
  assert.equal((await call('users', jwt(), 'POST', { name: 'helper', email: 'h@example.test', role: 'content_manager' })).status, 200);
});
