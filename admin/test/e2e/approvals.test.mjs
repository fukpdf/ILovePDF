import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { join } from 'node:path';
import { startServer, client, code, BOOT } from './harness.mjs';

const PW = 'Correct-Horse-Battery-9';
test('two-person approval', { timeout: 280000 }, async t => {
  const server = await startServer(8896);
  t.after(server.stop);
  const ok = async p => { const r = await p; assert.equal(r.status, 200, r.error); return r; };
  const no = async (status, p) => assert.equal((await p).status, status);
  const enrol = async (c, temp) => {
    const key = (await ok(c('mfa/start', 'POST', {}))).key;
    await ok(c('mfa/verify', 'POST', { code: await code(key) })); await ok(c('mfa/ack', 'POST', {}));
    if (temp) await ok(c('password', 'POST', { current: temp, password: PW }));
    await ok(c('stepup', 'POST', { password: PW, code: await code(key) }));
    return key;
  };
  const a = client(server.url), b = client(server.url);
  await ok(a('bootstrap', 'POST', { token: BOOT, name: 'alpha', email: 'a@example.test', password: PW }));
  await enrol(a);
  await no(400, a('approvals', 'PUT', { on: true }));
  const made = await ok(a('users', 'POST', { name: 'bravo', email: 'b@example.test', role: 'super_admin' }));
  await ok(b('login', 'POST', { login: 'bravo', password: made.password }));
  await enrol(b, made.password);
  await ok(a('approvals', 'PUT', { on: true }));

  const ask = await ok(a('users', 'POST', { name: 'charlie', email: 'c@example.test', role: 'super_admin' }));
  assert.ok(ask.pending && !ask.password);
  await no(400, a('users', 'POST', { name: 'charlie', email: 'c@example.test', role: 'super_admin' }));
  const has = async name => (await a('users')).users.some(u => u.name === name);
  assert.equal(await has('charlie'), false, 'nothing runs before approval');
  const first = (await a('approvals')).requests[0];
  await no(400, a('approvals', 'POST', { id: first.id, approve: true }));
  assert.ok((await ok(b('approvals', 'POST', { id: first.id, approve: true }))).password);
  assert.equal(await has('charlie'), true);
  await no(400, b('approvals', 'POST', { id: first.id, approve: true }));

  const bravo = (await a('users')).users.find(u => u.name === 'bravo').id;
  assert.ok((await ok(a('user', 'PATCH', { id: bravo, action: 'active', active: false }))).pending);
  const second = (await a('approvals')).requests.find(r => r.status === 'pending');
  await ok(b('approvals', 'POST', { id: second.id, approve: false, reason: 'no' }));
  await ok(b('me'));
  assert.ok((await ok(a('approvals', 'PUT', { on: false }))).pending, 'turning off needs approval');
  assert.equal((await a('approvals')).on, true);

  const values = (await a('policies')).values;
  await no(400, a('policies', 'PUT', { ...values, loginAttempts: 500 }));
  assert.ok(!(await ok(a('policies', 'PUT', { ...values, idleMinutes: 10 }))).pending, 'tightening is immediate');
  assert.ok((await ok(a('policies', 'PUT', values))).pending, 'loosening waits');
  assert.equal((await a('policies')).values.idleMinutes, 10);
  const loosen = (await a('approvals')).requests.find(r => r.status === 'pending' && r.payload.idleMinutes);
  await ok(b('approvals', 'POST', { id: loosen.id, approve: true }));
  assert.equal((await a('policies')).values.idleMinutes, values.idleMinutes);
  assert.ok((await a('policies')).history.length >= 3);

  if (!process.env.CHROMIUM_PATH) return;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies(Object.entries(b.jar).map(([name, value]) => ({ name, value, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Strict' })));
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  await page.goto(server.url + '/admin#approvals');
  await page.getByRole('button', { name: 'Approve', exact: true }).waitFor();
  const shots = process.env.SHOTS || '.';
  await page.screenshot({ path: join(shots, '12-approval-center.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(shots, '13-approval-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByText('Off. It needs at least').waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(server.url + '/admin#policies');
  await page.getByRole('button', { name: 'Save policy' }).waitFor();
  await page.screenshot({ path: join(shots, '16-security-policies.png'), fullPage: true });
});
