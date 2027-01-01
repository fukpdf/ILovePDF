import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startServer, client, code, BOOT } from './harness.mjs';

const PW = 'Correct-Horse-Battery-9';
test('website settings', { timeout: 280000 }, async t => {
  const server = await startServer(8900);
  t.after(server.stop);
  const a = client(server.url), pub = async () => (await (await fetch(server.url + '/api/public/config')).json()).site;
  assert.equal((await a('site')).status, 401);
  await a('bootstrap', 'POST', { token: BOOT, name: 'alpha', email: 'a@example.test', password: PW });
  const { key } = await a('mfa/start', 'POST', {});
  await a('mfa/verify', 'POST', { code: await code(key) });
  await a('mfa/ack', 'POST', {});
  const { values } = await a('site');
  assert.equal((await a('site', 'PUT', { ...values, noticeLink: 'javascript:alert(1)' })).status, 400);
  assert.equal((await a('site', 'PUT', { ...values, maintenance: true })).status, 403, 'maintenance needs step-up');
  assert.equal((await a('site', 'PUT', { ...values, notice: 'Hello visitors', noticeLink: '/merge-pdf', evil: 1 })).status, 200);
  assert.equal((await pub()).notice, 'Hello visitors');
  assert.equal((await pub()).evil, undefined);
  assert.equal((await a('stepup', 'POST', { password: PW, code: await code(key) })).status, 200);
  assert.equal((await a('site', 'PUT', { ...values, maintenance: true, maintenanceMessage: 'Back soon' })).status, 200);
  assert.equal((await pub()).maintenance, true);

  const custom = { ...values, heroTitle: 'My new heading', heroText: 'My new text', headerLabel: 'Blog', headerLink: '/blog', copyright: '© My Company', youtube: 'https://youtube.com/@example' };
  if (!process.env.CHROMIUM_PATH) return;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const shot = (page, name) => page.screenshot({ path: join(process.env.SHOTS || '.', name + '.png'), fullPage: true });
  // A stand-in public page running the real site script.
  const script = readFileSync(new URL('../../../public/shell/controls.js', import.meta.url), 'utf8');
  await context.route('**/demo', r => r.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width"><main><h1>Demo page</h1></main><script src="/demo.js"></script>' }));
  await context.route('**/demo.js', r => r.fulfill({ contentType: 'text/javascript', body: script }));
  // The real website files, served in front of the local Worker.
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
  await context.route(u => !/^\/(admin|api|demo)/.test(u.pathname), r => {
    const p = new URL(r.request().url()).pathname, file = p === '/' ? '/index.html' : /\.\w+$/.test(p) ? p : p + '.html';
    try { return r.fulfill({ contentType: types[file.split('.').pop()] || 'application/octet-stream', body: readFileSync(new URL('../../../public' + file, import.meta.url)) }); }
    catch { return r.fulfill({ status: 404, body: '' }); }
  });
  const visitor = await context.newPage();
  await visitor.goto(server.url + '/demo');
  await visitor.getByText('Back soon').waitFor();
  await shot(visitor, '20-maintenance');
  assert.equal((await a('site', 'PUT', custom)).status, 200);
  await new Promise(r => setTimeout(r, 200));
  const home = await context.newPage(), errors = [];
  home.on('pageerror', e => errors.push(e.message));
  await home.emulateMedia({ reducedMotion: 'reduce' });
  await home.route('**/api/public/config', async r => r.fulfill({ response: await r.fetch({ headers: { 'cache-control': 'no-cache' } }) }));
  await home.goto(server.url + '/');
  await home.getByRole('heading', { name: 'My new heading' }).waitFor();
  await home.locator('header.top nav').getByRole('link', { name: 'Blog' }).waitFor({ state: 'attached' });
  await home.locator('footer').getByText('© My Company').waitFor();
  await home.locator('footer').getByRole('link', { name: 'YouTube' }).waitFor();
  await home.screenshot({ path: join(process.env.SHOTS || '.', '22-homepage.png') });
  await home.locator('footer').screenshot({ path: join(process.env.SHOTS || '.', '23-footer.png') });
  await home.goto(server.url + '/merge-pdf');
  await home.locator('footer').getByText('© My Company').waitFor();
  assert.equal(await home.getByText('My new heading').count(), 0, 'homepage heading stays on the homepage');
  assert.deepEqual(errors, []);
  await context.addCookies(Object.entries(a.jar).map(([name, value]) => ({ name, value, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Strict' })));
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  await page.goto(server.url + '/admin#site');
  await page.getByRole('button', { name: 'Switch to Advanced Mode' }).waitFor();
  await shot(page, '18-simple-mode');
  await page.getByRole('button', { name: 'Switch to Advanced Mode' }).click();
  await page.getByLabel('Favicon address').waitFor();
  await shot(page, '19-advanced-mode');
  await page.getByRole('button', { name: 'Restore' }).last().click();
  await page.getByText('Website settings saved').waitFor();
  assert.equal((await pub()).maintenance, false, 'restore works');
  assert.equal((await pub()).notice, '');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole('button', { name: 'Save website settings' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(page, '21-mobile-settings');
});
