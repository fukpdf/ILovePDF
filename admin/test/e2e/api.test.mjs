import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, code, BOOT } from './harness.mjs';

const PW = 'Correct-Horse-Battery-9';
test('admin API end to end', { timeout: 600000 }, async t => {
  const server = await startServer(8890);
  t.after(server.stop);
  const boss = client(server.url), ok = (r, what) => { assert.equal(r.status, 200, `${what}: ${r.status} ${r.error}`); return r; };
  const is = async (status, p, what) => assert.equal((await p).status, status, what);
  let key, codes, staffKey, staffId, staffTemp;
  const elevate = async (c, k) => ok(await c('stepup', 'POST', { password: PW, code: await code(k) }), 'step-up');
  const signIn = async (c, name, k) => { ok(await c('login', 'POST', { login: name, password: PW }), 'login'); return ok(await c('mfa', 'POST', { code: await code(k) }), 'mfa'); };

  await t.test('bootstrap, enrolment and recovery codes', async () => {
    await is(403, boss('bootstrap', 'POST', { token: 'wrong', name: 'boss', email: 'boss@example.test', password: PW }), 'wrong setup key');
    await is(403, boss('login', 'POST', {}, 'https://evil.test'), 'foreign origin');
    ok(await boss('bootstrap', 'POST', { token: BOOT, name: 'boss', email: 'boss@example.test', password: PW }), 'bootstrap');
    await is(403, client(server.url)('bootstrap', 'POST', { token: BOOT, name: 'two', email: 'two@example.test', password: PW }), 'setup closes');
    await is(401, boss('state'), 'no data before 2-step');
    key = ok(await boss('mfa/start', 'POST', {}), 'start').key;
    codes = ok(await boss('mfa/verify', 'POST', { code: await code(key) }), 'verify').codes;
    assert.equal(codes.length, 10);
    ok(await boss('mfa/ack', 'POST', {}), 'ack');
    assert.equal(ok(await boss('me'), 'me').stage, 'full');
  });

  await t.test('trusted devices and new-device email', async () => {
    let list = ok(await boss('devices'), 'devices').devices;
    assert.equal(list.length, 1); assert.ok(list[0].current);
    const other = client(server.url), before = server.mails.length;
    await signIn(other, 'boss', key);
    list = ok(await boss('devices'), 'devices').devices;
    assert.equal(list.length, 2);
    await new Promise(r => setTimeout(r, 500));
    assert.ok(server.mails.slice(before).some(m => /new device/.test(m.subject) && m.to[0] === 'boss@example.test'));
    ok(await boss('devices', 'DELETE', { id: list.find(d => !d.current).id }), 'remove');
    await is(401, other('me'), 'removed device is signed out');
    const again = client(server.url);
    Object.assign(again.jar, { '__Host-admin-device': boss.jar['__Host-admin-device'] });
    assert.equal(ok(await again('login', 'POST', { login: 'boss', password: PW }), 'login').stage, 'mfa', 'a known device never skips 2-step');
  });

  await t.test('recovery code works once', async () => {
    const a = client(server.url);
    ok(await a('login', 'POST', { login: 'boss', password: PW }), 'login');
    ok(await a('mfa', 'POST', { code: codes[0] }), 'recovery');
    const b = client(server.url);
    ok(await b('login', 'POST', { login: 'boss', password: PW }), 'login');
    await is(401, b('mfa', 'POST', { code: codes[0] }), 'reuse');
  });

  await t.test('custom roles: create, edit, delete, escalation', async () => {
    await is(403, boss('roles', 'POST', { label: 'Helper', permissions: ['inbox.view'] }), 'needs step-up');
    await elevate(boss, key);
    ok(await boss('roles', 'POST', { label: 'Helper', permissions: ['inbox.view'] }), 'create');
    const made = ok(await boss('users', 'POST', { name: 'staff', email: 'staff@example.test', role: 'custom_helper' }), 'user');
    staffTemp = made.password;
    staffId = ok(await boss('users'), 'users').users.find(u => u.name === 'staff').id;
    await is(400, boss('roles', 'DELETE', { id: 'custom_helper' }), 'role in use');
    await is(400, boss('roles', 'PATCH', { id: 'admin', label: 'Admin', permissions: ['inbox.view'] }), 'built-in');
    ok(await boss('roles', 'PATCH', { id: 'custom_helper', label: 'Helper', permissions: ['inbox.view', 'inbox.edit'] }), 'edit');
    ok(await boss('roles', 'POST', { label: 'Spare', permissions: ['inbox.view'] }), 'create');
    ok(await boss('roles', 'DELETE', { id: 'custom_spare' }), 'delete');
    assert.ok(!ok(await boss('users'), 'users').roles.custom_spare);
  });

  await t.test('staff is limited by role', async () => {
    const staff = client(server.url);
    ok(await staff('login', 'POST', { login: 'staff', password: staffTemp }), 'login');
    staffKey = ok(await staff('mfa/start', 'POST', {}), 'start').key;
    ok(await staff('mfa/verify', 'POST', { code: await code(staffKey) }), 'verify');
    assert.equal(ok(await staff('mfa/ack', 'POST', {}), 'ack').stage, 'password');
    ok(await staff('password', 'POST', { current: staffTemp, password: PW }), 'password');
    await is(403, staff('users'), 'no users');
    await is(403, staff('audit'), 'no audit');
    await is(403, staff('roles', 'DELETE', { id: 'custom_helper' }), 'no roles');
    await is(403, staff('settings', 'PUT', { key: 'ads', value: {} }), 'no ads');
    const theirs = ok(await boss('devices'), 'devices').devices[0].id;
    await is(404, staff('devices', 'DELETE', { id: theirs }), 'cannot remove another user device');
    ok(await boss('user', 'PATCH', { id: staffId, action: 'mfa' }), 'reset');
    await is(401, staff('me'), 'reset signs out');
  });

  await t.test('passkey routes are protected (ceremony is covered by the UI test)', async () => {
    const fresh = client(server.url);
    await is(401, fresh('passkeys'), 'signed out');
    await signIn(fresh, 'boss', key);
    await is(403, fresh('passkeys', 'POST', {}), 'needs step-up');
    await is(403, fresh('import', 'POST', { settings: {}, pages: [] }), 'restore needs step-up');
    await is(403, fresh('settings', 'PUT', { key: 'ads', value: {} }), 'ads need step-up');
    await is(404, fresh('passkeys', 'PATCH', { id: 'nope', label: 'x' }), 'unknown key');
  });

  await t.test('content, settings, backup and inbox APIs', async () => {
    const prefs = ok(await boss('preferences'), 'prefs'); delete prefs.status;
    ok(await boss('preferences', 'PUT', { ...prefs, brand: 'Saved Name' }), 'save');
    assert.equal(ok(await boss('preferences'), 'prefs').brand, 'Saved Name');
    ok(await boss('page', 'PUT', { path: '/x', value: { title: 'T' } }), 'draft');
    ok(await boss('page', 'DELETE', { path: '/x' }), 'delete');
    ok(await boss('import', 'POST', { settings: {}, pages: [] }), 'import');
    await fetch(server.url + '/api/public/feedback', { method: 'POST', headers: { origin: server.url }, body: JSON.stringify({ message: 'broken' }) });
    const report = ok(await boss('state'), 'state').feedback[0];
    ok(await boss('feedback', 'PATCH', { id: report.id, status: 'resolved' }), 'status');
    assert.equal((await fetch(server.url + '/api/admin/login', { method: 'POST' })).status, 404, 'old prefix is gone');
  });

  await t.test('audit, rate limit and logout', async () => {
    const rows = ok(await boss('audit?category=security'), 'audit').total;
    assert.ok(rows > 10);
    const bad = client(server.url); let last;
    for (let i = 0; i < 12; i++) last = await bad('login', 'POST', { login: 'boss', password: 'wrong' });
    assert.equal(last.status, 429);
    const inbox = ok(await boss('notifications'), 'alerts').items;
    assert.ok(inbox.some(n => /new device/.test(n.title) && !n.seen));
    ok(await boss('notifications', 'POST', {}), 'read');
    assert.ok(ok(await boss('notifications'), 'alerts').items.every(n => n.seen));
    assert.match(last.error, /seconds|minutes/);
    ok(await boss('logout-all', 'POST', {}), 'logout all');
    await is(401, boss('me'), 'signed out');
  });
  assert.ok(server.mails.every(m => !JSON.stringify(m).includes(PW) && !codes.some(c => JSON.stringify(m).includes(c))), 'no secrets in mail');
});
