// Starts `wrangler dev` on a throwaway local database, plus a fake mail service.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';

export const BOOT = 'local-test-bootstrap-token-000000';
export async function startServer(port, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'admin-e2e-')), mails = [];
  const mail = createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { mails.push(JSON.parse(b)); res.end('{}'); }); });
  await new Promise(ok => mail.listen(port + 1, ok));
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'ilovepdf-admin', '--local', '--env=', '--persist-to', dir, '--file=schema.sql'], { env, stdio: 'ignore' });
  const vars = { SESSION_SECRET: randomBytes(48).toString('hex'), KEK_1: randomBytes(32).toString('base64url'), BOOTSTRAP_TOKEN: BOOT,
    RESEND_API_KEY: 'test', MAIL_FROM: 'admin@example.test', MAIL_API_URL: `http://127.0.0.1:${port + 1}`, ...extra };
  const child = spawn('npx', ['wrangler', 'dev', '--env=', '--port', String(port), '--persist-to', dir, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { env, detached: true, stdio: 'ignore' });
  const url = `http://localhost:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(url + '/admin/api/status')).ok) break; } catch {}
    if (i > 100) throw Error('server did not start');
    await new Promise(r => setTimeout(r, 300));
  }
  const sql = command => execFileSync('npx', ['wrangler', 'd1', 'execute', 'ilovepdf-admin', '--local', '--env=', '--persist-to', dir, '--command', command], { env, stdio: 'ignore' });
  return { url, mails, sql, stop: () => { process.kill(-child.pid); mail.close(); rmSync(dir, { recursive: true, force: true }); } };
}
// Each TOTP step works once, so hand out the next unused one (waiting if necessary).
const used = new Map();
export async function code(key) {
  let step = Math.max(Math.floor(Date.now() / 30000) - 1, (used.get(key) ?? 0) + 1);
  while (step > Math.floor(Date.now() / 30000) + 1) await new Promise(r => setTimeout(r, 1000));
  used.set(key, step);
  return new TOTP({ secret: Secret.fromBase32(key) }).generate({ timestamp: step * 30000 });
}
let ip = 0;
export function client(url) {
  const jar = {}, address = `10.0.0.${++ip}`;
  const call = async (path, method = 'GET', body, origin = url) => {
    const r = await fetch(url + '/admin/api/' + path, { method, body: body && JSON.stringify(body), headers: { origin, 'cf-connecting-ip': address, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; }
    return { status: r.status, ...await r.json() };
  };
  return Object.assign(call, { jar });
}
