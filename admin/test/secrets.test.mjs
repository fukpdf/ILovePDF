import test from 'node:test'; import assert from 'node:assert/strict'; import { randomBytes } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
import { putSecret, useSecret, listSecrets, rotateSecrets, deleteSecret } from '../src/lib/secrets.js';
const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), run: async () => db.prepare(sql).run(...args), first: async () => db.prepare(sql).get(...args), all: async () => ({ results: db.prepare(sql).all(...args) }) });
const env = { DB: { prepare: stmt }, KEK_1: randomBytes(32).toString('base64url') };
test('secret store: encrypted, masked, rotated, deleted', async () => {
  await putSecret(env, 'ai.demo', 'sk-test-1234567890abcd');
  assert.ok(!db.prepare('SELECT sealed FROM admin_secrets').get().sealed.includes('sk-test'));
  assert.deepEqual((await listSecrets(env)).map(x => x.value), ['••••••••abcd']);
  env.KEK_2 = randomBytes(32).toString('base64url'); env.KEK_VERSION = '2'; await rotateSecrets(env); delete env.KEK_1;
  assert.equal(await useSecret(env, 'ai.demo'), 'sk-test-1234567890abcd');
  await deleteSecret(env, 'ai.demo'); assert.equal((await listSecrets(env)).length, 0);
});
