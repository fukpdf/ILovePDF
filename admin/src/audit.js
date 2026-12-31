// One append-only log. Returns a statement so callers can write it in the same transaction as the change.
export const event = (env, actor, type, { target = null, result = 'ok', meta = null, category = 'security' } = {}) =>
  env.DB.prepare('INSERT INTO admin_audit_logs(id,actor_id,actor,category,type,target,result,meta) VALUES(?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), actor?.id ?? null, actor?.name ?? '-', category, type, target, result, meta && JSON.stringify(meta).slice(0, 4000));

export async function search(env, params) {
  const where = [], args = [];
  for (const k of ['category', 'result', 'actor', 'type']) if (params.get(k)) { where.push(k + '=?'); args.push(params.get(k).slice(0, 60)); }
  if (params.get('q')) { where.push("(type||' '||actor||' '||coalesce(target,'')) LIKE ?"); args.push('%' + params.get('q').slice(0, 60) + '%'); }
  const page = Math.max(1, Math.min(10000, params.get('page') | 0)), w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) n FROM admin_audit_logs' + w).bind(...args).first()).n;
  const rows = (await env.DB.prepare(`SELECT * FROM admin_audit_logs${w} ORDER BY ts DESC, rowid DESC LIMIT 25 OFFSET ?`).bind(...args, (page - 1) * 25).all()).results;
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / 25)) };
}
