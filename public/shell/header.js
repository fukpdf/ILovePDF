(() => {
  if (window.__header) return;
  window.__header = true;
  const $ = (s) => document.querySelector(s);
  let tools, loading;
  const load = () => (loading ||= fetch('/shell/tools.json').then((r) => { if (!r.ok) throw Error(); return r.json(); })
    .then((d) => (tools = d)).catch(() => { loading = null; return []; }));
  const link = (t) => { const a = document.createElement('a'); a.href = t.url; a.textContent = t.name; a.dataset.shell = ''; return a; };
  const distance = (a, b) => {
    // Two swapped letters ("pfd") count as one slip.
    for (let i = 0; i < a.length - 1; i++) if (a.length === b.length && a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2) === b) return 1;
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      row = next;
    }
    return row[b.length];
  };
  const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
  const text = (t) => `${t.name} ${t.category} ${t.url}`.toLowerCase();
  const correct = (query) => {
    const vocab = [...new Set(tools.flatMap((t) => words(text(t))))];
    return words(query).map((w) => {
      if (w.length < 3 || vocab.includes(w)) return w;
      const [best] = vocab.map((v) => [distance(w, v), v]).sort((x, y) => x[0] - y[0]);
      const limit = vocab.some((v) => v.includes(w)) ? 1 : w.length > 4 ? 2 : 1;
      return best && best[0] <= limit ? best[1] : w;
    }).join(' ');
  };
  const search = async () => {
    const input = $('.findbar input'), out = $('.findbar .out'), q = input.value.trim().toLowerCase();
    await load();
    if (input.value.trim().toLowerCase() !== q) return;
    out.textContent = '';
    if (!q) return;
    if (!tools) { out.textContent = 'Search is unavailable right now.'; return; }
    const fixed = correct(q);
    const hits = tools.filter((t) => words(fixed).every((w) => text(t).includes(w)));
    if (fixed !== words(q).join(' ')) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = `Did you mean: ${fixed}?`;
      b.onclick = () => { input.value = fixed; search(); input.focus(); };
      out.append(b);
    }
    out.append(...hits.map(link));
    if (!hits.length) out.append('No matching tool.');
  };
  const close = (keep) => {
    document.querySelectorAll('.hm[open]').forEach((d) => { if (d !== keep) d.open = false; });
    const bar = $('.findbar');
    if (bar && bar !== keep) { bar.hidden = true; $('button.find').setAttribute('aria-expanded', 'false'); }
  };
  const api = (path, body) => fetch(`/api/auth/${path}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const show = (user) => {
    const box = $('header.top .acct');
    if (!box) return;
    box.textContent = '';
    const b = document.createElement('button');
    b.type = 'button';
    if (user) {
      b.className = 'me'; b.title = 'Log out';
      const pic = document.createElement('i'), name = document.createElement('span');
      if (user.avatar_url) pic.append(Object.assign(new Image(), { src: user.avatar_url, alt: '' }));
      else pic.textContent = (user.name || user.email || '?')[0].toUpperCase();
      name.textContent = user.name || user.email;
      b.append(pic, name);
      b.onclick = async () => {
        if (!confirm('Log out?')) return;
        const r = await api('logout', {}).catch(() => null);
        if (r?.ok) { sessionStorage.removeItem('me'); show(null); }
      };
    } else { b.className = 'login'; b.textContent = 'Login'; b.onclick = dialog; }
    box.append(b);
  };
  const dialog = () => {
    const d = document.createElement('dialog');
    d.className = 'auth';
    d.innerHTML = '<form><h2>Login</h2><input name="name" placeholder="Your name" autocomplete="name" hidden><input name="email" type="email" placeholder="Email" autocomplete="email" required><input name="password" type="password" placeholder="Password" autocomplete="current-password" required><p aria-live="polite"></p><button>Login</button><button type="button" data-mode>Create an account</button><button type="button" data-close>Close</button></form>';
    const f = d.querySelector('form');
    let signup = false;
    d.querySelector('[data-mode]').onclick = (e) => {
      signup = !signup;
      f.elements.name.hidden = !signup; f.elements.name.required = signup;
      d.querySelector('h2').textContent = f.querySelector('button').textContent = signup ? 'Create account' : 'Login';
      e.target.textContent = signup ? 'I already have an account' : 'Create an account';
    };
    d.querySelector('[data-close]').onclick = () => d.close();
    d.onclose = () => d.remove();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const out = d.querySelector('p'), v = Object.fromEntries(new FormData(f));
      const r = await api(signup ? 'signup' : 'login', v).catch(() => null);
      const data = await r?.json().catch(() => null);
      if (r?.ok && data?.user) { sessionStorage.setItem('me', JSON.stringify(data.user)); show(data.user); d.close(); }
      else out.textContent = data?.error || 'Login is not available right now.';
    };
    document.body.append(d);
    d.showModal();
  };
  // Ask once per tab who is signed in.
  const account = async () => {
    let user = null;
    try {
      const saved = sessionStorage.getItem('me');
      if (saved) user = JSON.parse(saved);
      else {
        const r = await api('me');
        if (r.ok) user = (await r.json()).user;
        sessionStorage.setItem('me', JSON.stringify(user));
      }
    } catch { user = null; }
    show(user);
  };
  account();

  document.addEventListener('click', (e) => {
    const burger = e.target.closest('button.burger');
    if (burger) { burger.setAttribute('aria-expanded', String($('header.top').classList.toggle('open'))); return; }
    if (!e.target.closest('header.top')) $('header.top')?.classList.remove('open');
    const find = e.target.closest('button.find');
    if (find) {
      const bar = $('.findbar'), open = bar.hidden;
      close(); bar.hidden = !open; find.setAttribute('aria-expanded', String(open));
      if (open) bar.querySelector('input').focus();
      return;
    }
    const sum = e.target.closest('.hm>summary');
    if (sum) {
      close(sum.parentElement);
      const list = sum.parentElement.querySelector('[data-tools]');
      if (list && list.children.length < 2) load().then(() => { if (list.children.length < 2 && tools) list.append(...tools.map(link)); });
      return;
    }
    if (e.target.closest('header.top a') || !e.target.closest('header.top')) close();
  });
  document.addEventListener('input', (e) => { if (e.target.matches('.findbar input')) search(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && e.target.matches('.findbar input')) $('.findbar .out a')?.click();
  });
})();
