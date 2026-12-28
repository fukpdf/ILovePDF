// PDF to Word on the device: reading order (columns), headings, paragraphs, bold/italic, tables and pictures.
const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
const esc = s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RTL = /[\u0590-\u08FF\uFB1D-\uFEFF]/;
const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s);
});

const CJK = /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/;
const MARK = /^([•◦▪‣\-*–]|\d{1,3}[.)]|[a-zA-Z][.)]|\d+(\.\d+)+\.?)$/;
const LIST = /^([•◦▪‣\-*–]|\d{1,3}[.)])\s/;
const mult = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const median = a => a.sort((x, y) => x - y)[a.length >> 1];

// Text items in page coordinates (y grows downwards), so rotated and cropped pages read correctly.
function placed(items, view, fonts) {
  const flat = [], turned = [];
  for (const it of items) {
    if (!it.str) continue;
    const m = mult(view, it.transform), size = Math.hypot(m[2], m[3]) || it.height || 10;
    if (!it.str.trim()) continue;
    const f = fonts(it.fontName);
    const p = { x: m[4], y: m[5], w: it.width, size, str: it.str, b: f.b, i: f.i };
    // Sideways text (margin stamps) is kept, but outside the reading flow.
    (Math.abs(Math.atan2(m[1], m[0])) > 0.2 ? turned : flat).push(p);
  }
  return { flat, turned };
}

// Items -> segments: runs on one baseline with no wide gap between them.
function segmentsOf(items) {
  const rows = [];
  // Big items first, so superscripts and footnote marks join their line instead of forming their own.
  for (const p of [...items].sort((a, b) => b.size - a.size || a.y - b.y)) {
    let row = rows.find(r => Math.abs(r.y - p.y) < r.size * (p.size < r.size * 0.85 ? 0.55 : 0.4));
    if (!row) rows.push((row = { y: p.y, size: p.size, parts: [] }));
    row.parts.push(p);
  }
  const out = [];
  for (const row of rows) {
    const rtl = row.parts.filter(p => RTL.test(p.str)).length * 2 > row.parts.length;
    row.parts.sort((a, b) => a.x - b.x);
    let seg = null;
    const close = () => {
      if (!seg) return;
      if (rtl) seg.parts.reverse();
      const runs = []; let prev = null;
      for (const p of seg.parts) {
        const gap = prev ? (rtl ? prev.x - (p.x + p.w) : p.x - (prev.x + prev.w)) : 0;
        const space = prev && gap > row.size * 0.15 && !/\s$/.test(prev.str) && !/^\s/.test(p.str) ? ' ' : '';
        addRun(runs, space + p.str, p.b, p.i); prev = p;
      }
      // A line is as big as most of its letters, not its tallest symbol.
      const bySize = {}; seg.parts.forEach(p => { bySize[p.size] = (bySize[p.size] || 0) + p.str.length; });
      out.push({ x: seg.x, end: seg.end, y: row.y, size: Number(Object.keys(bySize).sort((a, b) => bySize[b] - bySize[a])[0]), runs, str: runs.map(r => r.t).join(''), rtl });
    };
    for (const p of row.parts) {
      const gap = seg ? p.x - seg.end : 0;
      if (!seg || (gap > row.size * 1.2 && !(seg.parts.length < 3 && MARK.test(seg.parts.map(q => q.str).join('').trim())))) { close(); seg = { x: p.x, end: p.x + p.w, parts: [] }; }
      seg.parts.push(p); seg.end = Math.max(seg.end, p.x + p.w);
    }
    close();
  }
  return out;
}
function addRun(runs, t, b, i) {
  const last = runs[runs.length - 1];
  if (last && last.b === b && last.i === i) last.t += t; else runs.push({ t, b, i });
}

// Reading order: find a column gutter; lines that cross it (titles, wide captions) split the page into bands.
function regions(segs, depth = 0) {
  if (segs.length < 16 || depth > 1) return [segs];
  let lo = Infinity, hi = -Infinity; segs.forEach(s => { lo = Math.min(lo, s.x); hi = Math.max(hi, s.end); });
  const width = hi - lo; let best = null;
  for (let x = lo + width * 0.25; x < lo + width * 0.75; x += 3) {
    const left = [], right = []; let cross = 0;
    for (const s of segs) if (s.end <= x + 1) left.push(s); else if (s.x >= x - 1) right.push(s); else cross++;
    if (left.length < 8 || right.length < 8 || cross > segs.length * 0.2) continue;
    const room = Math.min(...right.map(s => s.x)) - Math.max(...left.map(s => s.end));
    if (!best || cross < best.cross || (cross === best.cross && room > best.room)) best = { x, left, right, cross, room };
  }
  // Short cells on both sides are a table, not two columns of prose.
  if (!best || [best.left, best.right].some(side => side.filter(s => s.str.length >= 20 && s.end - s.x >= width * 0.18).length < 6)) return [segs];
  const wide = segs.filter(s => s.x < best.x - 1 && s.end > best.x + 1).sort((a, b) => a.y - b.y);
  const out = []; let top = -Infinity;
  for (const stop of [...wide, null]) {
    const bottom = stop ? stop.y : Infinity, inBand = s => s.y > top && s.y <= bottom && !wide.includes(s);
    for (const side of [best.left, best.right]) { const part = side.filter(inBand); if (part.length) out.push(...regions(part, depth + 1)); }
    if (stop) { const last = out[out.length - 1]; if (last?.wide) last.push(stop); else out.push(Object.assign([stop], { wide: true })); top = bottom; }
  }
  return out;
}

// One region, top to bottom -> paragraphs and tables.
function blocks(segs, words) {
  const rows = [];
  for (const s of segs.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - s.y) < 0.5) row.cells.push(s); else rows.push({ y: s.y, size: s.size, cells: [s] });
  }
  rows.forEach(r => r.cells.sort((a, b) => a.x - b.x));
  const right = Math.max(...segs.map(s => s.end)), out = [];
  let text = null;
  const flush = () => { if (text) out.push(text); text = null; };
  for (let i = 0; i < rows.length; i++) {
    let end = i;
    while (rows[i].cells.length > 1 && rows[end + 1]?.cells.length > 1 && rows[end + 1].y - rows[end].y < rows[end].size * 3.5) end++;
    if (end > i) {
      const group = rows.slice(i, end + 1), cols = [];
      for (const c of group.flatMap(r => r.cells).sort((a, b) => a.x - b.x)) {
        const last = cols[cols.length - 1];
        if (last && c.x < last.end) last.end = Math.max(last.end, c.end); else cols.push({ x: c.x, end: c.end });
      }
      // Two "columns" whose lines run on into each other are prose side by side, not a table.
      const sides = cols.length === 2 && group.length >= 8 ? cols.map(col => group.flatMap(r => r.cells.filter(c => c.x >= col.x && c.x < col.end))) : null;
      if (sides?.every(side => side.filter((c, k) => /^\p{Ll}/u.test(side[k + 1]?.str || '') && !/[.:;!?]$/.test(c.str) && c.str.length >= 25).length >= side.length * 0.3)) {
        flush(); sides.forEach(side => out.push(...blocks(side, words))); i = end; continue;
      }
      if (cols.length > 1 && cols.length <= 20) {
        flush();
        out.push({ table: group.map(r => cols.map(col => r.cells.filter(c => c.x >= col.x && c.x < col.end))), widths: cols.map((c, k) => (cols[k + 1]?.x ?? right) - c.x), size: rows[i].size });
        i = end; continue;
      }
    }
    const r = rows[i], str = r.cells.map(c => c.str).join('    '), x = r.cells[0].x, lineEnd = r.cells[r.cells.length - 1].end;
    const runs = []; r.cells.forEach((c, k) => c.runs.forEach((q, j) => addRun(runs, (k && !j ? '    ' : '') + q.t, q.b, q.i)));
    const joins = text && Math.abs(text.size - r.size) < 1 && r.y - text.y < r.size * 1.75 && r.y > text.y && !LIST.test(str)
      && !(/[.:!?۔]["'”’)]?$/.test(text.last) && (text.lastEnd < right - r.size * 4 || x > text.x + r.size * 0.8));
    if (!joins) { flush(); text = { runs, size: r.size, x, y: r.y, last: str, lastEnd: lineEnd }; continue; }
    const tail = text.runs[text.runs.length - 1], head = /(\p{L}+)-$/u.exec(tail.t), next = /^\p{Ll}+/u.exec(str);
    let gap = ' ';
    if (/\u00AD$/.test(tail.t)) { tail.t = tail.t.slice(0, -1); gap = ''; }
    else if (head && next) {
      // A word split across lines keeps its hyphen only if it looks like a compound: both halves are words and the joined form is not.
      const [h, t] = [head[1].toLowerCase(), next[0].toLowerCase()];
      gap = ''; if (words.has(h + t) || !(words.has(h) && words.has(t))) tail.t = tail.t.slice(0, -1);
    } else if (CJK.test(tail.t.slice(-1)) && CJK.test(str[0])) gap = '';
    addRun(text.runs, gap + runs[0].t, runs[0].b, runs[0].i); runs.slice(1).forEach(q => addRun(text.runs, q.t, q.b, q.i));
    text.y = r.y; text.last = str; text.lastEnd = lineEnd;
  }
  flush(); return out;
}

const run = (r, half) => `<w:r><w:rPr>${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>${RTL.test(r.t) ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(r.t)}</w:t></w:r>`;
const para = (runs, size, style, brk) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${brk ? '<w:pageBreakBefore/>' : ''}${runs.some(r => RTL.test(r.t)) ? '<w:bidi/>' : ''}</w:pPr>${runs.map(r => run(r, Math.max(2, Math.round(size * 2)))).join('')}</w:p>`;
function table({ table: rows, widths, size }, avail) {
  const k = avail / widths.reduce((a, b) => a + b, 0), w = widths.map(v => Math.max(200, Math.floor(v * k)));
  const edge = s => `<w:${s} w:val="single" w:sz="4" w:color="999999"/>`;
  const cell = (c, i) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/></w:tcPr>${para(c.flatMap((s, j) => j ? [{ t: ' ' }, ...s.runs] : s.runs), c[0]?.size || size)}</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${w.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${rows.map(r => `<w:tr>${r.map(cell).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
}

async function jpegOf(source, w, h) {
  const k = Math.min(1, 1800 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(source, 0, 0, c.width, c.height);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9)); c.width = c.height = 0; return blob;
}
async function bitmapOf(img) {
  if (img.bitmap) return img.bitmap;
  if (!img.data) return null;
  const { width, height, data } = img, rgba = new Uint8ClampedArray(width * height * 4), ch = data.length / (width * height);
  if (img.kind === 1) { // 1 bit per pixel, rows padded to whole bytes
    const stride = (width + 7) >> 3;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const p = (y * width + x) * 4; rgba.fill(data[y * stride + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0, p, p + 3); rgba[p + 3] = 255; }
  } else if (ch === 3 || ch === 4) {
    for (let p = 0; p < width * height; p++) { rgba.set(data.subarray(p * ch, p * ch + 3), p * 4); rgba[p * 4 + 3] = 255; }
  } else return null;
  return createImageBitmap(new ImageData(rgba, width, height));
}
// Follows the drawing commands to find each picture and where it sits on the page.
async function pictures(page, list, OPS, view, cache) {
  const found = [], stack = []; let m = view;
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i], a = list.argsArray[i];
    if (fn === OPS.save) stack.push(m); else if (fn === OPS.restore) m = stack.pop() || m;
    else if (fn === OPS.transform) m = mult(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = mult(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() || m;
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const w = Math.hypot(m[0], m[1]), h = Math.hypot(m[2], m[3]); if (w < 20 || h < 20) continue;
      const key = typeof a[0] === 'string' ? a[0] : null;
      let blob = key?.startsWith('g_') ? cache.get(key) : null;
      if (!blob) {
        const store = key?.startsWith('g_') ? page.commonObjs : page.objs;
        const img = key ? await new Promise(res => { const t = setTimeout(res, 5000, null); store.get(key, v => { clearTimeout(t); res(v); }); }) : a[0];
        const source = img && await bitmapOf(img); if (!source) continue;
        blob = await jpegOf(source, source.width, source.height);
        if (key?.startsWith('g_')) cache.set(key, blob);
      }
      found.push({ x: Math.min(m[4], m[4] + m[0] + m[2]), y: Math.min(m[5], m[5] + m[1] + m[3]), w, h, blob });
    }
  }
  return found;
}
// Sideways text: one paragraph per baseline, read along its own direction.
const segmentsOfTurned = items => [{ runs: [{ t: items.map(p => p.str).join(' '), b: false, i: false }], size: median(items.map(p => p.size)), y: Infinity }];


const white = c => !new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer).some(v => v !== 0 && v !== 0xFFFFFFFF);
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
// Second opinion from pdf-lib: does this page hold drawing commands that pdf.js came back empty from?
async function hasContent(file, n) {
  if (!window.PDFLib) await script('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
  const { PDFDocument, PDFName, PDFArray, decodePDFRawStream } = PDFLib;
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false, ignoreEncryption: true });
    const ref = doc.getPages()[n - 1].node.get(PDFName.of('Contents')); if (!ref) return false;
    const v = doc.context.lookup(ref), streams = v instanceof PDFArray ? v.asArray().map(r => doc.context.lookup(r)) : [v];
    return streams.some(st => decodePDFRawStream(st).decode().some(b => b > 32));
  } catch { return true; }
}

export async function convert(file, stopped, progress = () => {}) {
  const [lib] = await Promise.all([import(PDFJS + 'pdf.min.mjs'), zipLib()]);
  lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const damaged = () => Error('This PDF is too damaged to read. Try Repair PDF first.');
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise
    .catch(e => { throw e?.name === 'InvalidPDFException' ? damaged() : e; });
  const zip = new JSZip(), rels = [], pages = [], tally = {}, words = new Set(), cache = new Map(); let count = 0, scanned = 0;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw Error('cancelled');
      progress((n - 1) / doc.numPages * 95);
      // A page that cannot be read stops the job: never hand back a document with pages missing.
      const page = await doc.getPage(n).catch(() => { throw damaged(); }), vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent(), seen = {};
      // Scanned pages are rendered whole, so their drawing commands are not decoded twice.
      const list = content.items.some(it => it.str.trim()) ? await page.getOperatorList() : null;
      const fonts = id => seen[id] || (seen[id] = (() => {
        const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null, name = f?.name || '';
        return { b: !!f?.bold || /bold|black|heavy|-medi|demi/i.test(name), i: !!f?.italic || /italic|oblique|ital$/i.test(name) };
      })());
      const { flat, turned } = placed(content.items, vp.transform, fonts), out = { w: vp.width, h: vp.height, items: [] };
      pages.push(out);
      if (!flat.length && !turned.length) {
        // A scanned page has no text: keep it as a picture so nothing is lost.
        const big = page.getViewport({ scale: Math.min(2, 2000 / Math.max(vp.width, vp.height)) });
        const c = document.createElement('canvas'); c.width = big.width; c.height = big.height; await page.render({ canvasContext: c.getContext('2d'), viewport: big }).promise;
        // A white result is either a blank page or one whose content could not be decoded.
        if (white(c) && !(await page.getOperatorList()).fnArray.length && await hasContent(file, n)) throw damaged();
        out.items.push({ pic: { blob: await jpegOf(c, c.width, c.height), w: vp.width, h: vp.height } }); c.width = c.height = 0; scanned++; page.cleanup(); continue;
      }
      for (const p of flat) { const s = Math.round(p.size); tally[s] = (tally[s] || 0) + p.str.length; }
      let pics = await pictures(page, list, lib.OPS, vp.transform, cache);
      // A searchable scan: the full-page photo would only repeat the text.
      if (flat.reduce((t, p) => t + p.str.length, 0) > 100) pics = pics.filter(p => p.w * p.h < vp.width * vp.height * 0.85);
      // Words seen anywhere in the document decide how split words are joined, so layout waits for the last page.
      for (const p of flat) for (const w of p.str.split(/[^\p{L}]+/u).slice(0, /\p{L}-$/u.test(p.str) ? -2 : undefined)) if (w) words.add(w.toLowerCase());
      Object.assign(out, { segs: segmentsOf(flat), pics, turned });
      page.cleanup();
    }
  } finally { doc.destroy(); }
  for (const out of pages) {
    const { segs, pics, turned } = out; if (!segs) continue;
      for (const region of regions(segs)) {
        const inside = region.length ? blocks(region, words) : [];
        out.items.push(...inside);
      }
      // Each picture goes before the first block below it in its own column.
      for (const pic of pics.sort((a, b) => a.y - b.y)) {
        const at = out.items.findIndex(b => !b.pic && b.y > pic.y && (b.x === undefined || (b.x < pic.x + pic.w && b.lastEnd > pic.x)));
        out.items.splice(at < 0 ? out.items.length : at, 0, { pic });
      }
      for (const t of turned.length ? segmentsOfTurned(turned) : []) out.items.push(t);
  }

  const body = Number(Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]) || 11;
  const margin = 720, twips = v => Math.min(31680, Math.max(2880, Math.round(v * 20)));
  const section = p => `<w:sectPr><w:pgSz w:w="${twips(p.w)}" w:h="${twips(p.h)}"${p.w > p.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}"/></w:sectPr>`;
  const sizeOf = p => twips(p.w) + 'x' + twips(p.h), xml = [], media = new Map();
  const picture = ({ blob, w, h }, page, brk) => {
    let m = media.get(blob);
    if (!m) { m = ++count; media.set(blob, m); zip.file(`word/media/i${m}.jpg`, blob); rels.push(`<Relationship Id="rId${m + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/i${m}.jpg"/>`); }
    const k = Math.min(1, (twips(page.w) - margin * 2) / 20 / w, (twips(page.h) - margin * 2 - 400) / 20 / h), cx = Math.round(w * k * 12700), cy = Math.round(h * k * 12700), id = xml.length + 1;
    return `<w:p><w:pPr>${brk ? '<w:pageBreakBefore/>' : ''}<w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="i${m}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${m + 1}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  pages.forEach((page, n) => {
    const changed = n > 0 && sizeOf(page) !== sizeOf(pages[n - 1]);
    // A new paper size starts a new section (which breaks the page); otherwise break before the first block.
    if (changed) xml.push(`<w:p><w:pPr>${section(pages[n - 1])}</w:pPr></w:p>`);
    let brk = n > 0 && !changed;
    if (brk && (!page.items.length || page.items[0].table)) { xml.push('<w:p><w:pPr><w:pageBreakBefore/></w:pPr></w:p>'); brk = false; }
    for (const b of page.items) {
      if (b.pic) xml.push(picture(b.pic, page, brk));
      else if (b.table) xml.push(table(b, twips(page.w) - margin * 2));
      else {
        const length = b.runs.reduce((t, r) => t + r.t.length, 0);
        const style = b.size > body * 1.2 && length < 200 ? (b.size > body * 1.7 ? 'Heading1' : 'Heading2') : '';
        xml.push(para(b.runs, b.size, style, brk));
      }
      brk = false;
    }
  });
  progress(97);
  const W = 'http://schemas.openxmlformats.org/', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const style = (id, name, size) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  zip.file('[Content_Types].xml', `${head}<Types xmlns="${W}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`);
  zip.file('word/styles.xml', `${head}<w:styles xmlns:w="${W}wordprocessingml/2006/main"><w:docDefaults><w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Heading1', 'heading 1', 36)}${style('Heading2', 'heading 2', 28)}</w:styles>`);
  zip.file('word/document.xml', `${head}<w:document xmlns:w="${W}wordprocessingml/2006/main" xmlns:r="${W}officeDocument/2006/relationships" xmlns:wp="${W}drawingml/2006/wordprocessingDrawing" xmlns:a="${W}drawingml/2006/main" xmlns:pic="${W}drawingml/2006/picture"><w:body>${xml.join('')}${section(pages[pages.length - 1])}</w:body></w:document>`);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 }, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { blob, filename: file.name.replace(/\.pdf$/i, '') + '.docx', scanned };
}
