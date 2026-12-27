// QR Code and Barcode generators. Codes are drawn on the device and use the shared download page.
import { showResult, clearResult } from './result.js';
const load = src => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) return res();
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(); }; document.head.append(s);
});
const wifi = v => v.replace(/([\\;,:"])/g, '\\$1');

export function mount(main) {
  const $ = s => main.querySelector(s), v = n => $(`[name=${n}]`)?.value ?? '', qr = main.dataset.tool === 'qr-code-generator';
  const box = $('.code'), msg = t => ($('.msg').textContent = t);
  let make; // returns { canvas, svg() } or throws
  const lib = load(qr ? '/vendor/qrcode-generator@1.4.4/qrcode.js' : '/vendor/jsbarcode@3.11.5/dist/JsBarcode.all.min.js');

  function content() {
    const t = v('type'), text = v('text').trim();
    if (t === 'email') return v('to').trim() && 'mailto:' + v('to').trim() + '?subject=' + encodeURIComponent(v('subject')) + '&body=' + encodeURIComponent(v('body'));
    if (t === 'wifi') return v('ssid').trim() && `WIFI:T:${v('security')};S:${wifi(v('ssid'))};P:${wifi(v('password'))};H:${$('[name=hidden]').checked};;`;
    if (t === 'phone') return text && 'tel:' + text;
    return text;
  }
  function drawQr() {
    const data = content(); if (!data) return null;
    const size = Number(v('size')), dark = v('fg'), light = v('bg'), _utf = (window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']), model = window.qrcode(0, v('level'));
    model.addData(data, 'Byte'); model.make();
    const n = model.getModuleCount(), q = 4, cell = size / (n + q * 2); // 4-module quiet zone
    let path = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (model.isDark(r, c)) path += `M${c + q} ${r + q}h1v1h-1z`;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const g = canvas.getContext('2d');
    g.fillStyle = light; g.fillRect(0, 0, size, size); g.fillStyle = dark;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (model.isDark(r, c)) g.fillRect(Math.floor((c + q) * cell), Math.floor((r + q) * cell), Math.ceil(cell), Math.ceil(cell));
    const svg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${light}"/><path fill="${dark}" d="${path}"/></svg>`;
    return { canvas, svg };
  }
  function drawBar() {
    const value = v('text').trim(); if (!value) return null;
    const opts = { format: v('format'), width: Number(v('width')) || 2, height: Number(v('height')) || 100, fontSize: Number(v('fontsize')) || 18, margin: Number(v('margin')) || 10, displayValue: $('[name=label]').checked, lineColor: v('fg'), background: v('bg') };
    let ok = true; const canvas = document.createElement('canvas'); JsBarcode(canvas, value, { ...opts, valid: x => (ok = x) });
    if (!ok) throw Error('This value is not valid for the chosen barcode type.');
    const svg = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); JsBarcode(s, value, opts); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); return new XMLSerializer().serializeToString(s); };
    return { canvas, svg };
  }
  async function update() {
    try { await lib; } catch { return msg('The generator could not load.'); }
    main.querySelectorAll('[data-for]').forEach(e => (e.hidden = !e.dataset.for.split(' ').includes(v('type'))));
    try { make = qr ? drawQr() : drawBar(); msg(''); } catch (e) { make = null; msg(e.message.includes('overflow') || e.message.includes('long') ? 'Too much text for a QR code.' : e.message); }
    box.replaceChildren(...(make ? [make.canvas] : []));
    main.querySelectorAll('[data-a=png],[data-a=svg]').forEach(b => (b.disabled = !make));
  }
  const step = n => main.querySelectorAll('[data-step]').forEach(e => (e.hidden = e.dataset.step !== n));
  main.addEventListener('input', update); main.addEventListener('change', update);
  main.addEventListener('click', async e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'reset') { clearResult(); step('upload'); }
    if ((a !== 'png' && a !== 'svg') || !make) return;
    const blob = a === 'svg' ? new Blob([make.svg()], { type: 'image/svg+xml' }) : await new Promise(res => make.canvas.toBlob(res, 'image/png'));
    showResult(main, { blob, name: (qr ? 'qr-code.' : 'barcode.') + a }); step('done');
  });
  update();
  return clearResult;
}
