// Every page of the result is a flat image, so covered content cannot be recovered from the file.
import { showResult, clearResult, releaseResult, restoreResult } from './result.js';
import { progress } from './progress.js';
const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
export function mount(main) {
  const $ = s => main.querySelector(s), input = $('input[type=file]'), view = $('.sheet canvas');
  let doc, boxes = [], page = 1, start, live, job = 0, drawing = 0;
  const msg = t => ($('.msg').textContent = t);
  const bar = progress(main);
  const step = n => main.querySelectorAll('[data-step]').forEach(e => (e.hidden = e.dataset.step !== n));
  const lib = () => import(PDFJS + 'pdf.min.mjs').then(m => ((m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'), m));
  const pdfLib = () => window.PDFLib ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = '/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js'; s.onload = res; s.onerror = rej; document.head.append(s);
  });
  async function render(n, scale, width) {
    const p = await doc.getPage(n), base = p.getViewport({ scale: 1 });
    const vp = p.getViewport({ scale: width ? width / base.width : Math.min(scale, 4000 / Math.max(base.width, base.height)) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return { c, base };
  }
  const fill = (ctx, list, w, h) => { ctx.fillStyle = '#000'; for (const b of list) ctx.fillRect(b.x * w, b.y * h, b.w * w, b.h * h); };
  let shown; // bitmap of the current page without boxes
  function paint() {
    const ctx = view.getContext('2d'); ctx.drawImage(shown, 0, 0);
    fill(ctx, live ? [...boxes[page - 1], live] : boxes[page - 1], view.width, view.height);
    const total = boxes.reduce((s, l) => s + l.length, 0);
    $('.count').textContent = `${total} area${total === 1 ? '' : 's'} marked`;
    $('.go').disabled = !total;
  }
  async function show(n) {
    const my = ++drawing; page = n; const { c } = await render(n, 1, 900); if (my !== drawing) return;
    shown = c; view.width = c.width; view.height = c.height;
    $('.at').textContent = `Page ${n} of ${doc.numPages}`;
    $('[data-a=prev]').disabled = n === 1; $('[data-a=next]').disabled = n === doc.numPages; paint();
  }
  function reset() {
    job++; drawing++; doc?.destroy(); doc = null; boxes = []; live = start = null; clearResult(); input.value = ''; msg(''); step('upload');
  }
  async function open(file) {
    reset(); const my = job;
    if (!file || !/\.pdf$/i.test(file.name)) return msg('Only PDF files can be added.');
    try {
      bar(null, 'Opening file', file.name);
      pdfLib().catch(() => {}); // fetched early; run() waits for it and reports a failure
      const m = await lib(), d = await m.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
      if (my !== job) return d.destroy();
      doc = d; boxes = Array.from({ length: d.numPages }, () => []); step('preview'); await show(1);
    } catch { if (my === job) step('upload'), msg('Cannot read this file. It may be password protected or damaged.'); }
  }
  async function run() {
    const my = ++job; msg(''); bar(0, 'Redacting…', `${doc.numPages} pages`);
    try {
      await pdfLib(); const out = await PDFLib.PDFDocument.create();
      for (let n = 1; n <= doc.numPages; n++) {
        const { c, base } = await render(n, 2); if (my !== job) return;
        fill(c.getContext('2d'), boxes[n - 1], c.width, c.height);
        const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.92));
        const img = await out.embedJpg(await blob.arrayBuffer()); c.width = c.height = 0;
        out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
        bar((n / (doc.numPages + 1)) * 100, `Redacting page ${n} of ${doc.numPages}`, `${doc.numPages} pages`);
      }
      const bytes = await out.save(); if (my !== job) return;
      showResult(main, { blob: new Blob([bytes], { type: 'application/pdf' }), name: 'redacted.pdf', detail: 'check every page before sharing' }); step('done');
    } catch { if (my === job) { step('preview'); msg('Could not finish. Your device may be out of memory.'); } }
  }
  const at = e => { const r = view.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  view.onpointerdown = e => { start = at(e); view.setPointerCapture(e.pointerId); };
  view.onpointermove = e => { if (!start) return; const p = at(e); live = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) }; paint(); };
  view.onpointerup = () => { if (live && live.w > 0.005 && live.h > 0.005) boxes[page - 1].push(live); start = live = null; paint(); };
  view.onpointercancel = () => { start = live = null; paint(); };
  main.addEventListener('change', e => e.target === input && open(input.files[0]));
  main.addEventListener('dragover', e => e.preventDefault());
  main.addEventListener('drop', e => { e.preventDefault(); open(e.dataTransfer.files[0]); });
  main.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'pick') input.click(); else if (a === 'prev') show(page - 1); else if (a === 'next') show(page + 1);
    else if (a === 'undo') { boxes[page - 1].pop(); paint(); } else if (a === 'clear') { boxes[page - 1] = []; paint(); }
    else if (a === 'go') run(); else if (a === 'reset') reset(); else if (a === 'cancel') { job++; step('preview'); msg('Cancelled.'); }
  });
  restoreResult(main);
  return () => { job++; drawing++; doc?.destroy(); releaseResult(); };
}
