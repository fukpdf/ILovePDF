// Real browser run with a virtual passkey device. Set CHROMIUM_PATH if playwright-core cannot find a browser.
// Screenshots go to SHOTS (default: a temp folder).
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer, code, BOOT } from './harness.mjs';

const shots = process.env.SHOTS || join(tmpdir(), 'admin-shots'); mkdirSync(shots, { recursive: true });
const PW = 'Correct-Horse-Battery-9';
const server = await startServer(8894), browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
let passed = 0, failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  let key, answer = 'Renamed key';
  page.on('dialog', d => d.accept(d.type() === 'prompt' ? answer : undefined));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const btn = name => page.getByRole('button', { name, exact: true });
  const label = text => page.getByLabel(text);
  const toast = text => page.locator('#msg', { hasText: text }).waitFor();
  const card = title => page.locator('.card').filter({ has: page.getByRole('heading', { name: title }) });
  const shot = name => page.screenshot({ path: join(shots, name + '.png'), fullPage: true });
  const open = async (id, title) => { await page.goto(server.url + '/admin#' + id); await page.getByRole('heading', { level: 1, name: title }).waitFor(); await page.getByText('Loading…').waitFor({ state: 'detached' }); };
  const confirmIdentity = async () => { await label('Your password').fill(PW); await label('New 6-digit authenticator code').fill(await code(key)); await btn('Confirm').click(); };
  const confirmIfAsked = async () => { const ask = label('New 6-digit authenticator code'); if (await ask.waitFor({ timeout: 2000 }).then(() => true, () => false)) await confirmIdentity(); };
  const step = async (name, fn) => { try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message.split('\n')[0]); await shot('fail-' + passed + '-' + failed); await page.evaluate(() => document.querySelectorAll('dialog').forEach(d => d.remove())).catch(() => {}); } };

  await step('create first Super Admin and enrol', async () => {
    await page.goto(server.url + '/admin');
    await label('Setup key').fill(BOOT); await label('Username').fill('boss'); await label('Email').fill('boss@example.test'); await label('Password (12+').fill(PW);
    await btn('Create account').click();
    await page.getByText('Cannot scan?').click(); key = (await page.locator('pre').textContent()).trim();
    await label('6-digit code').fill(await code(key)); await btn('Turn on two-step verification').click();
    await label('I have saved').check(); await btn('Continue').click();
    await page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  });
  await step('add passkey (asks to confirm identity)', async () => {
    await open('security', 'Security Center');
    await label('Name for the new passkey').fill('Laptop');
    await btn('Add passkey').click(); await confirmIdentity(); await toast('Passkey added');
    await card('Passkeys').getByRole('cell', { name: 'Laptop', exact: true }).waitFor();
  });
  await step('rename passkey', async () => { await card('Passkeys').getByRole('button', { name: 'Rename' }).click(); await card('Passkeys').getByRole('cell', { name: answer }).waitFor(); });
  await step('security center screenshot', async () => { await card('Trusted devices').getByText('This device').waitFor(); await shot('01-security-center'); });
  await step('sign in with passkey instead of code', async () => {
    await btn('Sign out').click(); await label('Username or email').fill('boss'); await page.locator('input[type=password]').fill(PW); await btn('Continue').click();
    await btn('Use a passkey instead').waitFor(); await shot('02-two-step-with-passkey');
    await btn('Use a passkey instead').click(); await page.getByRole('heading', { level: 1 }).filter({ hasText: /Security Center|Overview/ }).waitFor();
  });
  await step('settings save persists', async () => {
    await open('settings', 'Settings'); await label('Dashboard name').fill('Saved Name'); await btn('Save settings').click(); await toast('Settings saved');
    await page.reload(); await page.locator('.side strong', { hasText: 'Saved Name' }).waitFor(); await shot('03-settings');
  });
  await step('content: save draft, publish, edit, delete', async () => {
    await open('content', 'Pages and SEO text'); await label('path').fill('/merge-pdf'); await label('title').first().fill('Merge PDF');
    await btn('Save draft').click(); await toast('Draft saved'); await btn('Publish page').click(); await toast('Published');
    await btn('Edit').click(); assert.equal(await label('path').inputValue(), '/merge-pdf'); await shot('04-content');
    await btn('Delete').click(); await page.getByText('/merge-pdf (published)').waitFor({ state: 'detached' });
  });
  await step('announcement publish', async () => {
    await open('announcement', 'Announcement'); await label('Show on homepage').check(); await label('Title').fill('Hello'); await btn('Publish').click(); await toast('Saved');
    assert.equal((await (await fetch(server.url + '/api/public/config')).json()).announcement.title, 'Hello');
  });
  await step('ads save', async () => {
    await open('ads', 'Ads'); await label('AdSense publisher ID').fill('ca-pub-1234567890123456'); await btn('Save ads').click(); await confirmIfAsked(); await toast('Saved'); await shot('05-ads');
  });
  await step('tool switches save', async () => { await open('switches', 'Tool switches'); await label('Turn off').first().check(); await btn('Save tool switches').click(); await confirmIfAsked(); await toast('Saved'); });
  await step('inbox: status, CSV and JSON export', async () => {
    await fetch(server.url + '/api/public/feedback', { method: 'POST', headers: { origin: server.url }, body: JSON.stringify({ message: 'Test report' }) });
    await open('inbox', 'Inbox'); await page.getByText('Test report').waitFor();
    await page.locator('.main .card select').selectOption('resolved');
    await page.waitForFunction(() => document.querySelector('.main .card select')?.value === 'resolved');
    for (const [name, file] of [['Export CSV', 'reports.csv'], ['Export JSON', 'reports.json']]) {
      const [d] = await Promise.all([page.waitForEvent('download'), btn(name).click()]); assert.equal(d.suggestedFilename(), file);
    }
    await shot('06-inbox');
  });
  await step('backup download and restore', async () => {
    await open('backup', 'Backup & Recovery');
    const [d] = await Promise.all([page.waitForEvent('download'), btn('Download backup').click()]);
    const file = join(shots, 'backup.json'); await d.saveAs(file);
    await page.locator('input[type=file]').setInputFiles(file); await btn('Restore backup').click(); await confirmIfAsked(); await toast('Restored'); await shot('07-backup');
  });
  await step('custom role: create, edit, delete', async () => {
    await open('users', 'Users & Permissions');
    const make = card('Create a custom role'); await make.getByLabel('Role name').fill('Helper'); await make.getByLabel('inbox.view').check();
    await make.getByRole('button', { name: 'Create role' }).click();
    // Identity was confirmed recently only if the passkey step is under 5 minutes old; sign-in started a new session.
    await confirmIfAsked(); await toast('Role created');
    const roles = card('Custom roles'); await roles.locator('summary').click(); await roles.getByLabel('inbox.edit').check();
    await roles.getByRole('button', { name: 'Save role' }).click(); await toast('Role saved');
    await roles.getByText('2 permissions').waitFor(); await roles.locator('summary').click(); await shot('08-custom-roles');
    await roles.getByRole('button', { name: 'Delete role' }).click(); await toast('Role deleted');
  });
  await step('notification bell and audit log', async () => {
    await btn('Security alerts').click(); await page.getByRole('dialog').getByText('A passkey was added').waitFor(); await shot('17-notifications'); await btn('Close').click();
    await open('activity', 'Activity Logs'); await page.getByRole('cell', { name: 'login.passkey' }).first().waitFor(); await shot('09-activity');
  });
  await step('log integrity and login history', async () => {
    await open('activity', 'Activity Logs'); await btn('Verify log').click(); await page.getByText('No tampering found').waitFor(); await shot('14-log-integrity');
    await open('security', 'Security Center'); await card('Login history').waitFor(); await shot('15-overview-history');
  });
  await step('mobile layout has no sideways scroll', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [id, title, file] of [['security', 'Security Center', '10-mobile-security'], ['users', 'Users & Permissions', '11-mobile-users']]) {
      await open(id, title); if (id === 'security') await card('Trusted devices').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ' overflows'); await shot(file);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  });
  await step('remove passkey and device', async () => {
    await open('security', 'Security Center'); await card('Passkeys').getByRole('button', { name: 'Remove' }).click(); await toast('Passkey removed');
    await card('Trusted devices').getByRole('button', { name: 'Remove' }).click(); await page.getByRole('heading', { name: 'Admin sign in' }).waitFor();
  });
  await step('no script or CSP errors', async () => assert.deepEqual(errors, []));
} finally {
  await browser.close(); server.stop();
  console.log(`${passed} passed, ${failed} failed. Screenshots: ${shots}`);
  process.exitCode = failed ? 1 : 0;
}
