// OCR PDF on the device. Searchable PDF keeps the original pages and adds invisible text; Word and text outputs too.
import { placed, segmentsOf, regions, unreadable } from './pdf2word.js';
import { createWorker, lanes, tilt, turn, flatten, unruled } from './pdf2word-ocr.js';

const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
const damaged = () => Error('This PDF is too damaged to read. Try Repair PDF first.');
const MODES = { fast: [1.8, '3'], balanced: [2.8, '3'], accurate: [3.2, '3'], 'layout-preserve': [2.4, '3'], 'table-priority': [2.8, '6'] };

// Contrast and black-and-white work on the evenly lit copy.
function prepare(canvas, mode) {
  if (mode === 'none') return canvas;
  const out = flatten(canvas);
  if (mode !== 'contrast' && mode !== 'bw') return out;
  const g = out.getContext('2d'), img = g.getImageData(0, 0, out.width, out.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = mode === 'bw' ? (d[i + k] > 160 ? 255 : 0) : Math.max(0, Math.min(255, (d[i + k] - 160) * 1.6 + 160));
  g.putImageData(img, 0, 0); return out;
}

// Lines in reading order (columns one after the other).
const textOf = items => regions(segmentsOf(items)).map(region => {
  const rows = [];
  for (const s of region.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - s.y) < Math.max(2, s.size * 0.4)) row.cells.push(s); else rows.push({ y: s.y, cells: [s] });
  }
  return rows.map(r => r.cells.sort((a, b) => (a.rtl ? b.x - a.x : a.x - b.x)).map(c => c.str).join('    ').replace(/(?<=[\u3040-\u30FF\u3400-\u9FFF]) (?=[\u3040-\u30FF\u3400-\u9FFF])/g, '')).join('\n');
}).join('\n');

// Puts the invisible text page over the page as the reader sees it, whatever its rotation or crop.
async function overlay(out, index, bytes) {
  const { degrees } = PDFLib, page = out.getPages()[index], [layer] = await out.embedPdf(bytes), { x, y, width, height } = page.getCropBox(), turned = ((page.getRotation().angle % 360) + 360) % 360;
  const side = turned % 180 ? { width: height, height: width } : { width, height };
  const at = { 0: [x, y], 90: [x + width, y], 180: [x + width, y + height], 270: [x, y + height] }[turned] || [x, y];
  page.drawPage(layer, { x: at[0], y: at[1], ...side, rotate: degrees(turned) });
}

export async function convert(file, opts = {}, stopped, progress = () => {}) {
  const language = opts.language || 'eng', format = opts.outputFormat || 'docx';
  if (format === 'docx') {
    const made = await (await import('./pdf2word.js')).convert(file, stopped, progress, { language });
    return { blob: made.blob, filename: made.filename, scanned: made.scanned };
  }
  const [scale, psm] = MODES[opts.ocrMode] || MODES.balanced, searchable = format === 'searchable-pdf';
  const lib = await import(PDFJS + 'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const assets = PDFJS.replace('build/', ''), bytes = await file.arrayBuffer();
  const doc = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/' }).promise
    .catch(e => { throw e?.name === 'InvalidPDFException' ? damaged() : e; });
  let out = null;
  const texts = new Array(doc.numPages).fill(''), layers = [], free = [], made = [], running = new Set(); let failed = null, done = 0, found = 0;
  try {
    if (searchable) {
      if (!window.PDFLib) await script('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
      out = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }).catch(() => { throw damaged(); });
      if (out.isEncrypted) throw Error('This PDF is password protected. Unlock it first.');
      if (out.getPageCount() !== doc.numPages) throw damaged();
    }
    const width = Math.min(lanes(), doc.numPages);
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw Error('cancelled');
      const page = await doc.getPage(n).catch(() => { throw damaged(); }), vp = page.getViewport({ scale: 1 }), content = await page.getTextContent();
      const chars = unreadable(content.items) ? 0 : content.items.reduce((t, i) => t + i.str.replace(/\s/g, '').length, 0);
      // A page with real text is used as it is: it is exact, and OCR could only make it worse.
      let native = chars >= 20;
      if (native && chars < 200) native = !(await page.getOperatorList()).fnArray.includes(lib.OPS.paintImageXObject);
      if (native) {
        texts[n - 1] = textOf(placed(content.items, vp.transform, () => ({}), []).flat); found += chars;
        page.cleanup(); progress(++done / doc.numPages * 95); continue;
      }
      const big = page.getViewport({ scale: Math.min(scale, 3600 / Math.max(vp.width, vp.height)) }), c = document.createElement('canvas'); c.width = big.width; c.height = big.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: big }).promise; page.cleanup();
      const job = (async () => {
        const worker = free.pop() || await (async () => { const w = await createWorker(language); await w.setParameters({ tessedit_pageseg_mode: psm }); made.push(w); return w; })();
        let seen = prepare(c, opts.preprocessing);
        // The hidden text must sit on the original pixels, so only the other outputs are straightened.
        const deg = searchable ? 0 : tilt(seen); if (deg) seen = turn(seen, deg);
        // Ruled lines make the reader skip table cells; removing them moves nothing.
        const clean = unruled(seen, big.scale).canvas;
        const { data } = await worker.recognize(clean, { pdfTextOnly: true }, { text: true, blocks: true, pdf: searchable });
        free.push(worker);
        const items = [];
        for (const line of data.lines || []) for (const w of line.words) {
          const str = w.text.trim(); if (!str || w.confidence < 30) continue;
          items.push({ x: w.bbox.x0 / big.scale, y: line.bbox.y1 / big.scale, w: (w.bbox.x1 - w.bbox.x0) / big.scale, size: Math.max(6, (line.bbox.y1 - line.bbox.y0) / big.scale * 0.85), str });
        }
        found += items.reduce((t, i) => t + i.str.length, 0);
        texts[n - 1] = (items.length && data.confidence < 45 ? `[Page ${n}: poor scan, please check this text]\n` : '') + textOf(items);
        if (searchable && items.length) layers[n - 1] = new Uint8Array(data.pdf);
        c.width = c.height = seen.width = seen.height = clean.width = clean.height = 0; progress(++done / doc.numPages * 95);
      })().catch(e => { failed = failed || e; }).finally(() => running.delete(job));
      running.add(job);
      if (running.size >= width) await Promise.race(running);
      if (failed) throw failed;
    }
    await Promise.all(running);
    if (failed) throw failed;
    if (stopped()) throw Error('cancelled');
  } finally { doc.destroy(); made.forEach(w => w.terminate()); }
  if (!found) throw Error('No readable text was found. Check the language, or try Accurate mode with a clearer scan.');
  const base = file.name.replace(/\.pdf$/i, '');
  if (!searchable) return { blob: new Blob(['\uFEFF' + texts.join('\n\n--- Page Break ---\n\n')], { type: 'text/plain;charset=utf-8' }), filename: base + '.txt' };
  for (let i = 0; i < layers.length; i++) if (layers[i]) await overlay(out, i, layers[i]);
  progress(98);
  return { blob: new Blob([await out.save()], { type: 'application/pdf' }), filename: base + '-searchable.pdf' };
}
