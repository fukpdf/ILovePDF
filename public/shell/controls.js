// Tool switches, anonymous counters and ad slots. If the server cannot be reached, the site works as normal.
(async () => {
  let c; try { const r = await fetch('/api/public/config'); if (!r.ok) return; c = await r.json(); } catch (e) { return; }
  const send = (event, tool) => fetch('/api/public/event', { method: 'POST', body: JSON.stringify({ event, tool }), keepalive: true }).catch(() => {});
  const box = 'margin:16px auto;max-width:560px;padding:16px;border:1px solid #f38020;border-radius:10px;background:#fff7ee;color:#0f172a;text-align:center';
  let seen, last;
  // Hide rather than remove: the tool's own script still expects its elements.
  const css = document.createElement('style'); css.textContent = 'main[data-off] > :not([data-note]){display:none!important}'; document.head.append(css);
  const ad = (name, where, how) => {
    const s = c.ads?.slots?.[name];
    if (!s?.on || document.querySelector(`[data-ad="${name}"]`) || !where) return;
    const el = document.createElement('ins');
    el.className = 'adsbygoogle'; el.dataset.ad = name; el.dataset.adClient = c.ads.client; el.dataset.adSlot = s.slot; el.dataset.adFormat = 'auto'; el.dataset.fullWidthResponsive = 'true';
    el.style.cssText = 'display:block;margin:16px 0;min-height:90px';
    where[how](el); (window.adsbygoogle = window.adsbygoogle || []).push({});
  };
  const apply = () => {
    const main = document.querySelector('main'); if (!main) return;
    const tool = main.dataset.tool || (location.pathname === '/' ? 'home' : '');
    if (main !== seen) {
      seen = main; last = '';
      if (tool) send('view', tool);
      const f = c.flags?.[main.dataset.tool];
      if (f) { const p = document.createElement('p'); p.style.cssText = box; p.textContent = f.note || 'This tool is temporarily unavailable.'; main.prepend(p); if (f.off) { p.dataset.note = ''; main.dataset.off = ''; } }
    }
    if (!c.ads?.homeOnly || tool === 'home') { ad('header', main, 'prepend'); ad('footer', main, 'append'); ad('tool', main.dataset.tool && main, 'append'); ad('sidebar', document.querySelector('[data-ad-sidebar]'), 'append'); }
    if (main.dataset.tool) {
      const done = main.querySelector('[data-step="done"]'), failed = main.querySelector('.msg')?.textContent.startsWith('Could not finish');
      const state = done?.offsetParent ? 'ok' : failed ? 'error' : '';
      if (state !== last) { last = state; if (state) send(state, main.dataset.tool); }
    }
  };
  apply(); new MutationObserver(apply).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
})();
