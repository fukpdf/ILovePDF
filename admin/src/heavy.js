// Work that needs more than the 10 ms CPU a Free plan Worker gets runs in this Durable Object
// (SQLite-backed objects are available on the Free plan with a much larger CPU limit).
import { hashLocal, verifyLocal } from './lib/crypto.js';
import { verifyLog } from './integrity.js';

export class Heavy {
  constructor(state, env) { this.env = env; }
  async fetch(req) {
    const { op, password, stored } = await req.json();
    if (op === 'hash') return Response.json({ out: await hashLocal(password) });
    if (op === 'check') return Response.json({ out: await verifyLocal(password, stored) });
    if (op === 'audit') return Response.json({ out: await verifyLog(this.env) });
    return new Response('Unknown', { status: 400 });
  }
}
// A few objects, so one sign-in does not have to wait behind all others.
export async function heavy(ns, body) {
  const stub = ns.get(ns.idFromName('h' + Math.floor(Math.random() * 4)));
  const res = await stub.fetch('https://heavy/', { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw Error('Security service is unavailable');
  return (await res.json()).out;
}
