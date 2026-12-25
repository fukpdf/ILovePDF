// Numbers to Words and Currency Converter on the shared layout.
const SOURCES = ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json', 'https://latest.currency-api.pages.dev/v1/currencies/usd.json'];
export function mount(main) {
  const $ = s => main.querySelector(s), out = $('output'), note = $('.note'), value = n => $(`[name=${n}]`).value;
  const words = main.dataset.tool === 'numbers-to-words';
  let rates, date = '';
  const script = new Promise((res, rej) => {
    if (!words || window.convertNumberToWords) return res();
    const s = document.createElement('script'); s.src = '/js/n2w-converter.js'; s.onload = res; s.onerror = rej; document.head.append(s);
  });
  const load = () => Promise.any(SOURCES.map(async u => {
    const r = await fetch(u, { signal: AbortSignal.timeout?.(7000) }), body = await r.json();
    if (!body?.usd) throw Error('bad rates'); date = body.date || ''; return body.usd;
  })).then(r => { rates = r; }, () => { rates = null; }).then(update);
  function update() {
    if (words) {
      const raw = value('number').trim(), mode = value('mode');
      $('.cur').hidden = mode === 'words';
      if (!raw || !window.convertNumberToWords) { out.textContent = ''; return; }
      const r = window.convertNumberToWords(raw, { mode, currency: value('currency'), suffix: mode === 'check' ? 'only' : 'exactly', letterCase: value('case') });
      out.textContent = r.error || r.text; return;
    }
    const a = Number(value('amount')), from = value('from'), to = value('to'), rate = c => (c === 'USD' ? 1 : rates?.[c.toLowerCase()]);
    out.textContent = '';
    if (rates === undefined) note.textContent = 'Loading rates…';
    else if (!rates) note.textContent = 'Live rates are unavailable. No estimated rate is shown.';
    else if (value('amount') === '' || !(a >= 0)) note.textContent = 'Enter a valid amount.';
    else if (!rate(from) || !rate(to)) note.textContent = 'No rate for this pair.';
    else {
      out.textContent = new Intl.NumberFormat(undefined, { style: 'currency', currency: to, maximumFractionDigits: 4 }).format((a / rate(from)) * rate(to));
      note.textContent = `1 ${from} = ${(rate(to) / rate(from)).toFixed(4)} ${to}${date ? ' · rates of ' + date : ''}`;
    }
  }
  main.addEventListener('input', update); main.addEventListener('change', update);
  main.addEventListener('click', async e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'copy' && out.textContent) { await navigator.clipboard.writeText(out.textContent).then(() => (note.textContent = 'Copied.'), () => (note.textContent = 'Could not copy.')); }
    if (a === 'swap') { const f = $('[name=from]'), t = $('[name=to]'); [f.value, t.value] = [t.value, f.value]; update(); }
  });
  if (words) script.then(update, () => (note.textContent = 'The converter could not load.')); else { update(); load(); }
  return () => {};
}
