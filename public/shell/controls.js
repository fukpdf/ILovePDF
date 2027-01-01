// Tool switches, anonymous counters and ad slots. If the server cannot be reached, the site works as normal.
(async () => {
  let c; try { const r = await fetch('/api/public/config'); if (!r.ok) return; c = await r.json(); } catch (e) { return; }
  // Website settings from the admin panel. Empty settings change nothing.
  // Preview: unsaved settings kept in this browser only, shown on /?preview=1.
  let preview = null;
  try { if (new URLSearchParams(location.search).has('preview')) preview = JSON.parse(localStorage.getItem('sitePreview')); } catch { preview = null; }
  const site = preview || c.site || {}, safe = u => /^(\/(?![\/\\])|https:\/\/)/.test(u || '');
  // A scheduled window uses the visitor's clock and applies when a page is loaded.
  const now = Date.now(), scheduled = now >= Date.parse(site.maintenanceFrom) && now < Date.parse(site.maintenanceUntil);
  if (site.maintenance || scheduled) {
    const cover = document.createElement('dialog');
    cover.style.cssText = 'box-sizing:border-box;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:64px 24px;background:#fff;color:#0f172a;text-align:center;font-size:20px';
    cover.textContent = site.maintenanceMessage || 'We are doing maintenance. Please come back soon.';
    cover.addEventListener('cancel', e => e.preventDefault());
    document.body.append(cover); cover.showModal();
    return;
  }
  if (site.notice) {
    const bar = document.createElement(safe(site.noticeLink) ? 'a' : 'div');
    if (safe(site.noticeLink)) bar.href = site.noticeLink;
    bar.dataset.siteNotice = ''; bar.textContent = site.notice;
    bar.style.cssText = 'display:block;padding:10px 16px;background:#fff7ee;border-bottom:1px solid #f38020;color:#0f172a;text-align:center';
    document.body.prepend(bar);
  }
  if (safe(site.favicon)) { const links = document.querySelectorAll('link[rel~="icon"]'); links.forEach(l => l.setAttribute('href', site.favicon)); }
  // Theme and brand. Only values the owner filled in are applied.
  const root = document.documentElement.style, paint = (name, value) => { if (/^#[0-9a-f]{6}$/i.test(value || '')) root.setProperty(name, value); };
  paint('--accent', site.primaryColor); paint('--accent-hover', site.primaryColor); paint('--ink', site.textColor); paint('--bg', site.bgColor); paint('--accent-soft', site.secondaryColor);
  const font = { system: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: 'monospace' }[site.font];
  if (font) document.body.style.fontFamily = font;
  // Keep button text readable on a dark accent colour.
  const rgb = /^#[0-9a-f]{6}$/i.test(site.primaryColor || '') && [1, 3, 5].map(i => parseInt(site.primaryColor.substr(i, 2), 16));
  if (rgb && rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 < 140) { const style = document.createElement('style'); style.textContent = '.btn.primary,.big{color:#fff}'; document.head.append(style); }
  if (/^\d{1,2}$/.test(site.radius || '')) root.setProperty('--r', site.radius + 'px');
  const logo = document.querySelector('header.top .logo');
  if (logo) {
    const name = logo.querySelector('span'), image = logo.querySelector('img');
    if (name && site.siteName) name.textContent = site.siteName;
    if (image && safe(site.logo)) image.src = site.logo;
  }
  // Header and footer stay in place while shell pages change, so they are set once.
  const link = (parent, href, label) => { const a = document.createElement('a'); a.href = href; a.textContent = label; a.style.marginRight = '12px'; parent.append(a); };
  const nav = document.querySelector('header.top nav'), foot = document.querySelector('footer .foot');
  const anchor = line => { const [label, href] = line.split('|').map(x => x.trim()); if (!safe(href)) return ''; const a = document.createElement('a'); a.href = href; a.textContent = label; return a; };
  if (nav && site.headerMenu) nav.replaceChildren(...site.headerMenu.split('\n').map(anchor));
  document.querySelectorAll('footer .cols > div').forEach((column, i) => {
    const text = site['footer' + (i + 1)]; if (!text) return;
    const [heading, ...lines] = text.split('\n'), h = document.createElement('h3'); h.textContent = heading;
    // The translate button is a feature, not a link, so it stays.
    column.replaceChildren(h, ...lines.map(anchor), ...column.querySelectorAll('a[data-translate]'));
  });
  if (nav && site.headerLabel && safe(site.headerLink)) link(nav, site.headerLink, site.headerLabel);
  if (foot) {
    const line = foot.querySelector('span:last-of-type');
    if (line && site.copyright) line.textContent = site.copyright;
    if (safe(site.footerLogo)) { const img = document.createElement('img'); img.src = site.footerLogo; img.alt = ''; img.height = 32; foot.prepend(img); }
    if (site.tagline) { const t = document.createElement('span'); t.textContent = site.tagline; t.style.marginRight = '12px'; foot.append(t); }
    [['contactEmail', 'Contact'], ['supportEmail', 'Support']].forEach(([k, label]) => { if (/^[^@\s<>]+@[^@\s<>]+$/.test(site[k] || '')) link(foot, 'mailto:' + site[k], label); });
    [['facebook', 'Facebook'], ['youtube', 'YouTube'], ['twitter', 'X']].forEach(([k, label]) => { if (safe(site[k])) link(foot, site[k], label); });
  }
  const hero = main => {
    if (location.pathname !== '/') return;
    const title = main.querySelector('h1'), sub = main.querySelector('h1 + p.sub');
    if (title && site.heroTitle) title.textContent = site.heroTitle;
    if (sub && site.heroText) sub.textContent = site.heroText;
    if (sub && site.heroButtonLabel && safe(site.heroButtonLink)) {
      const button = document.createElement('a'); button.className = 'btn'; button.href = site.heroButtonLink; button.textContent = site.heroButtonLabel;
      const row = document.createElement('div'); row.style.cssText = 'text-align:center;margin:12px 0'; row.append(button); sub.after(row);
    }
    if (site.seoTitle) document.title = site.seoTitle;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && site.seoDescription) meta.content = site.seoDescription;
    const tabs = main.querySelector(':scope > .chips'), article = main.querySelector(':scope > .rich');
    // style, not the hidden attribute, so the site's own scripts cannot undo it.
    if (tabs && site.hideCategories) tabs.style.display = 'none';
    if (article && site.hideArticle) article.style.display = 'none';
    if (article && tabs && site.articleFirst) main.insertBefore(article, tabs);
    if (site.bannerText) {
      const banner = document.createElement(safe(site.bannerLink) ? 'a' : 'div'); if (safe(site.bannerLink)) banner.href = site.bannerLink;
      banner.textContent = site.bannerText; banner.style.cssText = 'display:block;margin:16px 0;padding:16px;border:2px solid var(--accent);border-radius:var(--r);text-align:center;font-weight:700;color:var(--ink)';
      main.querySelector(':scope > header')?.after(banner);
    }
    const parts = { categories: tabs, tools: main.querySelector(':scope > .grid'), text: article };
    if (site.sectionOrder) site.sectionOrder.split(',').forEach(k => { const part = parts[k.trim()]; if (part) main.append(part); });
  };
  const cards = main => main.querySelectorAll('a.tool').forEach(a => {
    const o = c.cards?.[a.getAttribute('href')]; if (!o) return;
    const title = a.querySelector('h2'), info = a.querySelector('p');
    if (o.category) a.dataset.c = o.category;
    if (title && o.name) title.textContent = o.name;
    if (info && o.text) info.textContent = o.text;
    if (o.position) a.style.order = o.position - 1000;
    if (title && o.featured && !title.dataset.star) { title.dataset.star = '1'; title.append(' ★'); }
    // style, not the hidden attribute: the homepage search toggles that one.
    if (o.hidden) a.style.display = 'none';
  });
  // Custom text for the legal pages. Everything is inserted as text, never as HTML.
  const inline = (tag, line) => {
    const n = document.createElement(tag), parts = line.split(/\[([^\]]+)\]\(((?:\/(?!\/)|https:\/\/|mailto:)[^)\s]*)\)/);
    for (let i = 0; i < parts.length; i += 3) { n.append(parts[i]); if (parts[i + 1]) { const a = document.createElement('a'); a.href = parts[i + 2]; a.textContent = parts[i + 1]; n.append(a); } }
    return n;
  };
  const doc = main => {
    const d = c.docs?.[location.pathname.replace(/\.html$/, '') + (/^\/page(\.html)?$/.test(location.pathname) ? '?p=' + new URLSearchParams(location.search).get('p') : '')], title = main.querySelector('h1');
    if (!d || !title) return;
    let top = title; while (top.parentElement !== main) top = top.parentElement;
    while (top.nextSibling) top.nextSibling.remove();
    title.textContent = d.title;
    const stamp = [...top.querySelectorAll('p')].find(p => p.textContent.trim().startsWith('Last updated'));
    if (stamp && d.updated) stamp.textContent = 'Last updated: ' + new Date(d.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    main.append(...d.body.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
      if (b.startsWith('## ')) return inline('h2', b.slice(3));
      if (!b.startsWith('- ')) return inline('p', b);
      const list = document.createElement('ul'); list.append(...b.split('\n').map(l => inline('li', l.replace(/^- /, '')))); return list;
    }));
  };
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
      hero(main); cards(main); doc(main);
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
