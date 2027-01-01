// Tamper-evident audit log: each entry's HMAC covers the one before it.
import { keyed } from './lib/crypto.js';

const key = env => (env.AUDIT_KEY || env.SESSION_SECRET) + ':audit';
const digest = (env, prev, r) => keyed(key(env), JSON.stringify([prev, r.seq, r.id, r.ts, r.actor_id, r.actor, r.category, r.type, r.target, r.result, r.meta]));
const after = async (env, seq, limit = 500) => (await env.DB.prepare('SELECT rowid AS seq,* FROM admin_audit_logs WHERE rowid>? ORDER BY rowid LIMIT ?').bind(seq, limit).all()).results;

// Safe to run twice at once: both compute the same values and the second insert is ignored.
export async function sealLog(env) {
  const last = await env.DB.prepare('SELECT seq,hash FROM admin_audit_integrity ORDER BY seq DESC LIMIT 1').first();
  let prev = last?.hash || '';
  const inserts = [];
  // Small batches: a Free plan request may run 50 D1 queries in total.
  for (const r of await after(env, last?.seq || 0, 20)) {
    prev = await digest(env, prev, r);
    inserts.push(env.DB.prepare('INSERT OR IGNORE INTO admin_audit_integrity(seq,hash) VALUES(?,?)').bind(r.seq, prev));
  }
  if (inserts.length) await env.DB.batch(inserts);
}

export async function verifyLog(env) {
  await sealLog(env);
  let prev = '', seq = 0, checked = 0;
  for (;;) {
    const seals = (await env.DB.prepare('SELECT seq,hash FROM admin_audit_integrity WHERE seq>? ORDER BY seq LIMIT 500').bind(seq).all()).results;
    if (!seals.length) return { intact: true, checked };
    const rows = await after(env, seq);
    for (let i = 0; i < seals.length; i++) {
      const r = rows[i];
      if (!r || r.seq !== seals[i].seq || await digest(env, prev, r) !== seals[i].hash) return { intact: false, checked, at: r?.ts || null };
      prev = seals[i].hash; seq = r.seq; checked++;
    }
  }
}
