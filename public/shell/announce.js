// Homepage announcement: covers the screen until closed.
// To announce: edit the text below, set SHOW to true and give ID a new value.
(async () => {
  let SHOW = true, ID = 'announce-1', TITLE = 'Your PDF tools, right in your browser',
    TEXT = 'Merge, split and compress your PDFs. No sign-up needed.', LINK = '/merge-pdf', ACTION = 'Try Merge PDF';
  if (!['/', '/index.html'].includes(location.pathname)) return;
  // Once the admin panel is live it decides; until then the text above is used.
  try {
    const r = await fetch('/api/public/config');
    const a = r.ok && (await r.json()).announcement;
    if (a) ({ show: SHOW, title: TITLE, text: TEXT, link: LINK, action: ACTION } = a), ID = 'announce-' + a.id;
  } catch (e) {}
  if (!SHOW || !['/', '/index.html'].includes(location.pathname)) return;
  try { if (localStorage.getItem(ID)) return; } catch (e) {}
  const show = () => {
    if (document.getElementById('splash')) return setTimeout(show, 200);
    const css = document.createElement('style');
    css.textContent = '.announce{box-sizing:border-box;width:min(560px,calc(100% - 32px));max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:56px 24px 32px;border:0;border-top:6px solid #f38020;border-radius:16px;background:#fff;color:#0f172a;text-align:center}.announce::backdrop{background:rgba(15,23,42,.72)}.announce h2{margin:0 0 12px;font-size:26px;line-height:1.25}.announce p{display:block;margin:0 0 24px;font-size:16px;line-height:1.5;color:#475569}.announce a{display:inline-block;padding:14px 26px;border-radius:10px;background:#f38020;color:#0f172a;font-weight:700;text-decoration:none}.announce button{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:#f1f5f9;color:#0f172a;font-size:26px;cursor:pointer}html:has(.announce[open]){overflow:hidden}';
    const box = document.createElement('dialog');
    box.className = 'announce'; box.setAttribute('aria-labelledby', 'announce-title');
    box.innerHTML = `<button type="button" aria-label="Close announcement">×</button><h2 id="announce-title"></h2><p></p><a></a>`;
    box.querySelector('h2').textContent = TITLE; box.querySelector('p').textContent = TEXT;
    box.querySelector('a').textContent = ACTION; box.querySelector('a').setAttribute('href', LINK);
    const done = () => { try { localStorage.setItem(ID, '1'); } catch (e) {} box.remove(); css.remove(); };
    box.addEventListener('close', done);
    box.querySelector('button').onclick = () => box.close();
    box.querySelector('a').addEventListener('click', () => box.close());
    document.head.append(css); document.body.append(box); box.showModal();
  };
  show();
})();
