// The one progress display for every tool: "upload" (opening files) and "process". pct null = the engine reports none.
export function progress(main) {
  const box = main.querySelector('[data-step=busy]'), bar = box.querySelector('progress'), label = box.querySelector('.label');
  const make = cls => box.querySelector('.' + cls) || bar.insertAdjacentElement(cls === 'pfile' ? 'beforebegin' : 'afterend', Object.assign(document.createElement('p'), { className: cls }));
  const file = make('pfile'), big = make('ppct');
  return function show(pct, text, detail = '') {
    main.querySelectorAll('[data-step]').forEach(e => (e.hidden = e !== box));
    file.textContent = detail; file.translate = false;
    const known = typeof pct === 'number';
    if (known) { pct = Math.max(0, Math.min(100, pct)); bar.value = pct; } else bar.removeAttribute('value');
    big.textContent = known ? Math.floor(pct) + '%' : '';
    label.textContent = text;
    box.dataset.phase = /^(Opening|Preparing)/.test(text) ? 'upload' : 'process'; // the tool animation belongs to processing only
  };
}
