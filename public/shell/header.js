(() => {
  if (window.__header) return;
  window.__header = true;
  const $ = (s) => document.querySelector(s);
  let tools, loading;
  const load = () => (loading ||= fetch('/shell/tools.json').then((r) => { if (!r.ok) throw Error(); return r.json(); })
    .then((d) => (tools = d)).catch(() => { loading = null; return []; }));
  const link = (t) => { const a = document.createElement('a'); a.href = t.url; a.textContent = t.name; a.dataset.shell = ''; return a; };
  // Menus are built from the tool list the first time they open, one column per category.
  const fill = (list) => {
    if (list.dataset.done || !tools) return;
    list.dataset.done = '1';
    const cats = list.dataset.cats === '*' ? [...new Set(tools.map((t) => t.category))] : list.dataset.cats.split('|');
    for (const cat of cats) {
      const col = document.createElement('section'), title = document.createElement('h4');
      title.textContent = cat;
      col.append(title, ...tools.filter((t) => t.category === cat).map(link));
      list.append(col);
    }
  };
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
  // Accounts use Firebase Authentication (free tier). Hosting serves the public project config.
  let config;
  const key = () => (config ||= fetch('/__/firebase/init.json').then((r) => { if (!r.ok) throw Error(); return r.json(); })
    .then((c) => c.apiKey).catch((e) => { config = null; throw e; }));
  const api = async (method, body) => {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${await key()}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw Error(data.error?.message || 'FAILED');
    return data;
  };
  const MESSAGES = {
    EMAIL_EXISTS: 'This email already has an account. Please log in.',
    INVALID_LOGIN_CREDENTIALS: 'Email or password is not correct.',
    INVALID_EMAIL: 'Please enter a valid email.',
    WEAK_PASSWORD: 'Use a password of at least 6 characters.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Please try again later.',
  };
  const explain = (e) => MESSAGES[e.message.split(' ')[0]] || 'Login is not available right now.';
  // Only name, email and picture are kept in this browser; no password or token.
  const remember = (u) => { try { u ? localStorage.setItem('me', JSON.stringify(u)) : localStorage.removeItem('me'); } catch {} };
  const show = (user) => {
    const box = $('header.top .acct');
    if (!box) return;
    box.textContent = '';
    const b = document.createElement('button');
    b.type = 'button';
    if (user) {
      b.className = 'me'; b.title = 'Log out';
      const pic = document.createElement('i'), name = document.createElement('span');
      if (user.photo) pic.append(Object.assign(new Image(), { src: user.photo, alt: '' }));
      else pic.textContent = (user.name || user.email)[0].toUpperCase();
      name.textContent = user.name || user.email;
      b.append(pic, name);
      b.onclick = () => { if (confirm('Log out?')) { remember(null); show(null); } };
    } else { b.className = 'login'; b.textContent = 'Login'; b.onclick = dialog; }
    box.append(b);
  };
  const dialog = () => {
    const d = document.createElement('dialog');
    d.className = 'auth';
    d.innerHTML = '<form><h2>Login</h2><input aria-label="Your name" name="name" placeholder="Your name" autocomplete="name" hidden><input aria-label="Email" name="email" type="email" placeholder="Email" autocomplete="email" required><input aria-label="Password" name="password" type="password" placeholder="Password" autocomplete="current-password" minlength="6" required><p aria-live="polite"></p><button>Login</button><button type="button" data-mode>Create an account</button><button type="button" data-reset>Forgot password?</button><button type="button" data-close>Close</button></form>';
    const f = d.querySelector('form'), out = d.querySelector('p');
    let signup = false, busy = false;
    d.querySelector('[data-mode]').onclick = (e) => {
      signup = !signup;
      f.elements.name.hidden = !signup; f.elements.name.required = signup; out.textContent = '';
      d.querySelector('h2').textContent = f.querySelector('button').textContent = signup ? 'Create account' : 'Login';
      e.target.textContent = signup ? 'I already have an account' : 'Create an account';
    };
    d.querySelector('[data-reset]').onclick = async () => {
      const email = f.elements.email;
      if (!email.value || !email.checkValidity()) { out.textContent = 'Type your email first.'; return; }
      try { await api('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.value }); out.textContent = 'If that account exists, a reset email is on its way.'; }
      catch (e) { out.textContent = explain(e); }
    };
    d.querySelector('[data-close]').onclick = () => d.close();
    d.onclose = () => d.remove();
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      const { name, email, password } = Object.fromEntries(new FormData(f));
      try {
        const u = await api(signup ? 'signUp' : 'signInWithPassword', { email, password, returnSecureToken: true });
        if (signup) {
          // The account exists now; a failed extra step must not look like a failed sign-up.
          await api('update', { idToken: u.idToken, displayName: name }).catch(() => {});
          await api('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: u.idToken }).catch(() => {});
        }
        const me = { name: signup ? name : u.displayName, email: u.email, photo: u.profilePicture };
        remember(me); show(me); d.close();
      } catch (err) { out.textContent = explain(err); }
      busy = false;
    };
    document.body.append(d);
    d.showModal();
  };
  try { show(JSON.parse(localStorage.getItem('me'))); } catch { show(null); }

  document.addEventListener('click', (e) => {
    const burger = e.target.closest('button.burger');
    if (burger) { burger.setAttribute('aria-expanded', String($('header.top').classList.toggle('open'))); return; }
    if (!e.target.closest('header.top')) $('header.top')?.classList.remove('open');
    const find = e.target.closest('button.find');
    if (find) {
      const bar = $('.findbar'), open = bar.hidden;
      close(); $('header.top').classList.remove('open'); bar.hidden = !open; find.setAttribute('aria-expanded', String(open));
      if (open) bar.querySelector('input').focus();
      return;
    }
    const sum = e.target.closest('.hm>summary');
    if (sum) {
      close(sum.parentElement);
      const list = sum.parentElement.querySelector('[data-cats]');
      if (list) load().then(() => fill(list));
      return;
    }
    if (e.target.closest('header.top a') || !e.target.closest('header.top')) close();
  });
  document.addEventListener('input', (e) => { if (e.target.matches('.findbar input')) search(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const back = $('.hm[open]>summary') || ($('.findbar:not([hidden])') && $('button.find'));
      close(); $('header.top')?.classList.remove('open'); back?.focus();
    }
    if (e.key === 'Enter' && e.target.matches('.findbar input')) $('.findbar .out a')?.click();
  });
})();
