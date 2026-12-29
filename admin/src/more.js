const text = (v, n) => String(v ?? '').slice(0, n);
export const PAGE_FIELDS = { title: 70, description: 170, canonical: 200, ogTitle: 90, ogDescription: 200, ogImage: 200, heading: 100, body: 4000 };
export function cleanPage(path, v) {
  if (!/^\/[a-z0-9\-\/]*$/.test(path) || /^\/(admin|api)/.test(path) || path.length > 100) throw Error('Bad page path');
  const p = Object.fromEntries(Object.entries(PAGE_FIELDS).map(([k, n]) => [k, text(v?.[k], n).trim()]));
  for (const k of ['canonical', 'ogImage']) if (p[k] && !p[k].startsWith('https://')) throw Error(k + ' must start with https://');
  return p;
}
export function cleanAds(v) {
  const client = text(v.client, 30).trim();
  if (client && !/^ca-pub-\d{16}$/.test(client)) throw Error('Publisher ID looks like ca-pub-1234567890123456');
  const slots = Object.fromEntries(['header', 'sidebar', 'tool', 'footer'].map(k => {
    const s = v.slots?.[k] || {}, slot = text(s.slot, 20).trim();
    if (slot && !/^\d{6,20}$/.test(slot)) throw Error('Slot ID must be digits');
    return [k, { on: s.on === true && !!slot && !!client, slot }];
  }));
  return { client, slots, homeOnly: v.homeOnly === true };
}
// Anonymous counters only: no IP, no file name, no visitor ID.
export function count(env, event, tool, country) {
  return env.DB.prepare('INSERT INTO stats VALUES(date(\'now\'),?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1').bind(event, tool, country).run();
}
export async function overview(env) {
  const q = sql => env.DB.prepare(sql).all().then(r => r.results), w = "FROM stats WHERE day>=date('now','-29 day')";
  return {
    totals: Object.fromEntries((await q(`SELECT event,SUM(n) n ${w} GROUP BY event`)).map(r => [r.event, r.n])),
    days: await q(`SELECT day,SUM(n) n ${w} AND event='view' GROUP BY day ORDER BY day`),
    topTools: await q(`SELECT tool,SUM(n) n ${w} AND event='view' GROUP BY tool ORDER BY n DESC LIMIT 8`),
    countries: await q(`SELECT country,SUM(n) n ${w} AND event='view' GROUP BY country ORDER BY n DESC LIMIT 8`)
  };
}
export async function purge(env, path) {
  if (!env.CF_ZONE_ID || !env.CF_PURGE_TOKEN || !env.SITE_URL) return 'not configured';
  const r = await fetch(`https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/purge_cache`, { method: 'POST', headers: { authorization: 'Bearer ' + env.CF_PURGE_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ files: [env.SITE_URL + path] }) });
  return r.ok ? 'purged' : 'purge failed';
}
// Puts published SEO text and content into the site's HTML. All values are escaped by HTMLRewriter.
export async function rewrite(req, env) {
  const url = new URL(req.url);
  const origin = () => fetch(env.SITE_ORIGIN ? new Request(env.SITE_ORIGIN + url.pathname + url.search, req) : req);
  if (req.method !== 'GET') return origin();
  let p; try { const row = await env.DB.prepare('SELECT live FROM pages WHERE path=?').bind(url.pathname).first(); p = row?.live && JSON.parse(row.live); } catch (e) { console.error(e); }
  const res = await origin();
  if (!p || !res.ok || !res.headers.get('content-type')?.includes('text/html')) return res;
  const seen = {}, metas = [['name', 'description', p.description], ['property', 'og:title', p.ogTitle], ['property', 'og:description', p.ogDescription], ['property', 'og:image', p.ogImage]].filter(m => m[2]);
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let h = new HTMLRewriter();
  if (p.title) h = h.on('head > title', { element: e => e.setInnerContent(p.title) });
  for (const [a, key, value] of metas) h = h.on(`meta[${a}="${key}"]`, { element: e => { seen[key] = 1; e.setAttribute('content', value); } });
  if (p.canonical) h = h.on('link[rel="canonical"]', { element: e => { seen.canonical = 1; e.setAttribute('href', p.canonical); } });
  h = h.on('head', { element: e => e.onEndTag(end => {
    for (const [a, key, value] of metas) if (!seen[key]) end.before(`<meta ${a}="${key}" content="${esc(value)}">`, { html: true });
    if (p.canonical && !seen.canonical) end.before(`<link rel="canonical" href="${esc(p.canonical)}">`, { html: true });
  }) });
  if (p.body) h = h.on('main', { element: e => e.append(`<section>${p.heading ? `<h2>${esc(p.heading)}</h2>` : ''}${p.body.split(/\n\s*\n/).map(x => `<p>${esc(x)}</p>`).join('')}</section>`, { html: true }) });
  return h.transform(res);
}
