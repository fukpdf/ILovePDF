import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, code, BOOT } from './harness.mjs';

test('audit integrity and login history', { timeout: 200000 }, async t => {
  const server = await startServer(8898);
  t.after(server.stop);
  const a = client(server.url);
  await a('bootstrap', 'POST', { token: BOOT, name: 'alpha', email: 'a@example.test', password: 'Correct-Horse-Battery-9' });
  assert.equal((await a('audit/verify')).status, 401);
  const { key } = await a('mfa/start', 'POST', {});
  await a('mfa/verify', 'POST', { code: await code(key) });
  await a('mfa/ack', 'POST', {});
  const first = await a('audit/verify');
  assert.ok(first.intact && first.checked > 0);
  const o = await a('overview');
  assert.equal(o.status, 200, o.error);
  assert.ok(o.logins.length > 0);
  assert.equal(o.totals['Active admins without 2-step'], 0);
  server.sql("DROP TRIGGER admin_audit_no_update; UPDATE admin_audit_logs SET actor='someone' WHERE rowid=1");
  assert.equal((await a('audit/verify')).intact, false, 'edit is detected');
});
