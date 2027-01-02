// Word to PDF on the device: the browser lays the document out, HarfBuzz shapes it, the PDF keeps real text.
import { readDocx } from './word2pdf-read.js';

const FACES = {
  carlito: ['Carlito-Regular', 'Carlito-Bold', 'Carlito-Italic', 'Carlito-BoldItalic'],
  caladea: ['Caladea-Regular', 'Caladea-Bold', 'Caladea-Italic', 'Caladea-BoldItalic'],
  sans: ['LiberationSans-Regular', 'LiberationSans-Bold', 'LiberationSans-Italic', 'LiberationSans-BoldItalic'],
  serif: ['LiberationSerif-Regular', 'LiberationSerif-Bold', 'LiberationSerif-Italic', 'LiberationSerif-BoldItalic'],
  mono: ['LiberationMono-Regular', 'LiberationMono-Bold', 'LiberationMono-Italic', 'LiberationMono-BoldItalic'],
  naskh: ['NotoNaskhArabic-Regular', 'NotoNaskhArabic-Bold'], nastaliq: ['NotoNastaliqUrdu-Regular', 'NotoNastaliqUrdu-Bold']
};
const FONT_DIR = '/vendor/fonts-doc/', HB = '/vendor/harfbuzzjs@0.4.15/';
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
// Arabic-Indic and Urdu digits on their own read left to right, so only letters make a word right-to-left.
const STRONG = /[\u05D0-\u05EA\u0620-\u064A\u066E-\u06D3\u06D5\u06FA-\u06FF\u0750-\u077F\u08A0-\u08C7\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const PX = 4 / 3;
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(Error('A converter file could not be loaded. Check your connection once and try again.')); }; document.head.append(s); });
const tick = () => new Promise(r => setTimeout(r));

let engine;
export async function setup() {
  if (engine) return engine;
  if (!window.PDFLib) await script('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
  if (!window.createHarfBuzz) await script(HB + 'hb.js');
  if (!window.hbjs) await script(HB + 'hbjs.js');
  const hb = window.hbjs(await window.createHarfBuzz({ locateFile: f => HB + f }));
  const sub = (await WebAssembly.instantiate(await (await fetch(HB + 'hb-subset.wasm')).arrayBuffer())).instance.exports;
  return (engine = { hb, sub, files: new Map() });
}

// A face is fetched once, then used by the page layout and by the PDF alike.
export async function face(key, bold, italic) {
  const list = FACES[key], i = list.length === 4 ? (bold ? 1 : 0) + (italic ? 2 : 0) : bold ? 1 : 0, name = list[i];
  if (!engine.files.has(name)) engine.files.set(name, (async () => {
    const res = await fetch(FONT_DIR + name + '.ttf'); if (!res.ok) throw Error('A font could not be loaded. Check your connection once and try again.');
    const data = await res.arrayBuffer();
    const css = new FontFace('w2p-' + name, data.slice(0)); await css.load(); document.fonts.add(css);
    const hbFace = engine.hb.createFace(engine.hb.createBlob(data), 0), font = engine.hb.createFont(hbFace), view = new DataView(data);
    const tables = {}; for (let k = 0; k < view.getUint16(4); k++) { const o = 12 + k * 16; tables[String.fromCharCode(...new Uint8Array(data, o, 4))] = view.getUint32(o + 8); }
    const upem = hbFace.upem, hhea = tables.hhea;
    return { name, data, font, upem, ascent: view.getInt16(hhea + 4) / upem, descent: -view.getInt16(hhea + 6) / upem, gap: view.getInt16(hhea + 8) / upem };
  })().catch(e => { engine.files.delete(name); throw e; }));
  return engine.files.get(name);
}

const BASE_CSS = `:host{all:initial}*{box-sizing:border-box;margin:0;padding:0}
.page{font-kerning:normal;text-rendering:geometricPrecision;color:#000;-webkit-text-size-adjust:none;text-size-adjust:none}
.p{display:flow-root}.l{white-space:pre-wrap;overflow-wrap:break-word;tab-size:4}
.t{border-collapse:collapse;table-layout:fixed}.t td{overflow-wrap:break-word}
.num{display:inline-block;text-indent:0;white-space:pre}.tab{display:inline-block;white-space:pre;overflow:clip;text-indent:0;vertical-align:baseline}
img{max-width:100%;vertical-align:baseline}.tbx{display:block;text-indent:0}.missing{display:inline-block;border:0.75pt dashed #999;text-align:center;overflow:hidden;max-width:100%}
.pb{display:inline}`;

// Give every span its real font, and every paragraph the line height Word would use.
async function dress(root) {
  for (const e of root.querySelectorAll('[data-font]')) {
    const f = await face(e.dataset.font, e.dataset.b, e.dataset.i);
    e.style.fontFamily = `"w2p-${f.name}","w2p-NotoNaskhArabic-Regular"`;
    e.w2p = f;
    if (e.classList.contains('l')) {
      const natural = f.ascent + f.descent + f.gap, rule = e.dataset.lineRule, v = +e.dataset.line;
      // "single" in Word is the font's own line; other values scale it.
      const inner = [...e.querySelectorAll('span[data-font]')];
      let tall = natural; for (const s of inner) { const g = await face(s.dataset.font, s.dataset.b, s.dataset.i); if (s.textContent.trim() && /naskh|nastaliq/.test(s.dataset.font)) tall = Math.max(tall, g.ascent + g.descent + g.gap); }
      const size = Math.max(parseFloat(e.style.fontSize), ...inner.filter(s => s.textContent.trim()).map(s => parseFloat(s.style.fontSize) || 0));
      const sizeUsed = inner.some(s => s.textContent.trim()) ? Math.max(...inner.filter(s => s.textContent.trim()).map(s => parseFloat(s.style.fontSize) || 0)) || size : size;
      const single = sizeUsed * tall;
      const lh = rule === 'exact' ? v / 20 : rule === 'atLeast' ? Math.max(v / 20, single) : single * v / 240;
      e.style.lineHeight = lh + 'pt'; e.style.fontSize = sizeUsed + 'pt';
    }
  }
}

// Tabs: each one stretches to the next stop, left to right in reading order.
function setTabs(root, tabStop) {
  for (const line of root.querySelectorAll('.l')) {
    const tabs = [...line.querySelectorAll('.tab')]; if (!tabs.length) continue;
    const stops = JSON.parse(line.dataset.tabs || '[]'), rtl = line.parentElement.dir === 'rtl';
    for (const t of tabs) t.style.width = '0px';
    for (const t of tabs) {
      const box = line.getBoundingClientRect(), r = t.getBoundingClientRect();
      const at = (rtl ? box.right - r.right : r.left - box.left) / PX;
      let stop = stops.find(s => s.pos > at + 0.5);
      const indent = +line.dataset.indent;
      if (!stop && indent < 0 && at < -0.5) stop = { pos: 0, kind: 'left' };
      if (!stop) stop = { pos: (Math.floor((at + 0.5) / tabStop) + 1) * tabStop, kind: 'left' };
      let width = stop.pos - at;
      if (stop.kind === 'right' || stop.kind === 'end' || stop.kind === 'center' || stop.kind === 'decimal') {
        const range = document.createRange(); range.setStartAfter(t); const next = tabs[tabs.indexOf(t) + 1]; if (next) range.setEndBefore(next); else range.setEnd(line, line.childNodes.length);
        const rest = [...range.getClientRects()].reduce((a, q) => Math.max(a, q.width), 0) / PX;
        width -= stop.kind === 'center' ? rest / 2 : rest;
      }
      const room = box.width / PX - at - 0.5;
      t.style.width = Math.max(1, Math.min(width, room)) + 'pt';
      if (stop.leader && stop.leader !== 'none') t.dataset.leader = stop.leader === 'hyphen' ? '-' : stop.leader === 'underscore' ? '_' : '.';
    }
  }
}

// Read where everything in one block landed. Coordinates are in points from the block's top left.
export function measure(block, origin) {
  // Left is taken from the column, so a block's own indent or centring is kept.
  const own = block.getBoundingClientRect(), base = origin || { left: (block.parentElement || block).getBoundingClientRect().left, top: own.top }, items = [], cuts = [], range = document.createRange();
  const X = x => (x - base.left) / PX, Y = y => (y - base.top) / PX;
  const rect = r => ({ x: X(r.left), y: Y(r.top), w: r.width / PX, h: r.height / PX });
  const all = [block, ...block.querySelectorAll('*')];
  for (const e of all) if (e.dataset.bg) for (const r of e.getClientRects()) items.push({ k: 'bg', ...rect(r), c: e.dataset.bg });
  for (const e of all) {
    const s = e.style;
    if (s.borderTopStyle || s.borderBottomStyle || s.borderLeftStyle || s.borderRightStyle || e.classList.contains('missing')) {
      const r = rect(e.getBoundingClientRect()), cs = getComputedStyle(e);
      for (const [side, x1, y1, x2, y2] of [['Top', r.x, r.y, r.x + r.w, r.y], ['Bottom', r.x, r.y + r.h, r.x + r.w, r.y + r.h], ['Left', r.x, r.y, r.x, r.y + r.h], ['Right', r.x + r.w, r.y, r.x + r.w, r.y + r.h]]) {
        const w = parseFloat(cs['border' + side + 'Width']) / PX;
        if (w && cs['border' + side + 'Style'] !== 'none') items.push({ k: 'line', x1, y: Math.min(y1, y2), x2, h: Math.abs(y2 - y1), w, c: cs['border' + side + 'Color'], dash: cs['border' + side + 'Style'], edge: side });
      }
    }
    if (e.dataset.edges) {
      const r = rect(e.getBoundingClientRect());
      for (const [side, b] of Object.entries(JSON.parse(e.dataset.edges))) {
        if (!b) continue;
        const flat = side === 'top' || side === 'bottom', x1 = side === 'right' ? r.x + r.w : r.x, y = side === 'bottom' ? r.y + r.h : r.y;
        items.push({ k: 'line', x1, y, x2: flat ? r.x + r.w : x1, h: flat ? 0 : r.h, w: b.w, c: '#' + b.c, dash: b.s, edge: side });
      }
    }
    if (e.tagName === 'IMG') items.push({ k: 'img', el: e, ...rect(e.getBoundingClientRect()) });
  }
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const span = node.parentElement, f = span.w2p; if (!f) continue;
    const cs = getComputedStyle(span), size = parseFloat(cs.fontSize) / PX;
    const field = span.closest('[data-field]')?.dataset.field, link = span.dataset.link;
    const text = node.data, word = /[^\s\u00a0\u200b]+/g;
    const emit = (str, r) => items.push({ k: 'text', str, ...rect(r), f, size, color: cs.color, field, link, caps: cs.fontVariant === 'small-caps' });
    for (let m; (m = word.exec(text));) {
      range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
      let rects = [...range.getClientRects()].filter(r => r.width > 0);
      if (!rects.length) continue;
      if (rects.every(r => Math.abs(r.top - rects[0].top) < 2)) {
        const l = Math.min(...rects.map(r => r.left)), rt = Math.max(...rects.map(r => r.right));
        emit(m[0], { left: l, top: rects[0].top, width: rt - l, height: rects[0].height });
      } else {
        // A word too long for the line: place it piece by piece.
        let start = m.index, prev = null;
        const flush = end => { if (end > start) { range.setStart(node, start); range.setEnd(node, end); const r = range.getClientRects()[0]; if (r) emit(text.slice(start, end), r); start = end; } };
        for (let i = m.index; i < m.index + m[0].length; i++) { range.setStart(node, i); range.setEnd(node, i + 1); const r = range.getClientRects()[0]; if (r && prev !== null && Math.abs(r.top - prev) > 2) flush(i); if (r) prev = r.top; }
        flush(m.index + m[0].length);
      }
    }
    const leader = span.closest('.tab')?.dataset.leader;
    if (leader) { const r = span.closest('.tab').getBoundingClientRect(), one = 0.28 * size, n = Math.floor(r.width / PX / one) - 1; if (n > 2) items.push({ k: 'text', fit: true, str: leader.repeat(n), x: X(r.left), y: Y(r.top), w: n * one, h: r.height / PX, f, size, color: cs.color }); }
    if (span.dataset.u || span.dataset.s) { range.selectNodeContents(node); for (const r of range.getClientRects()) { const q = rect(r), y = q.y + q.h * f.ascent / (f.ascent + f.descent) + (span.dataset.s ? -size * 0.28 : size * 0.12); items.push({ k: 'line', x1: q.x, x2: q.x + q.w, y, h: 0, w: Math.max(0.5, size / 16), c: cs.color, deco: q.y + q.h / 2 }); } }
  }
  // Places where a page may break: between lines of a paragraph, between rows of a table.
  if (block.tagName === 'TABLE') for (const tr of block.querySelectorAll(':scope>tbody>tr')) {
    const r = rect(tr.getBoundingClientRect()); if ([...tr.cells].every(c => c.rowSpan === 1)) cuts.push(r.y + r.h);
  }
  else {
    const tops = [];
    for (const i of items.filter(i => i.k === 'text' || i.k === 'img').sort((a, b) => a.y - b.y)) { const last = tops[tops.length - 1]; if (last && i.y < last[1] - 1.5) last[1] = Math.max(last[1], i.y + i.h); else tops.push([i.y, i.y + i.h]); }
    for (let k = 1; k < tops.length; k++) cuts.push((tops[k - 1][1] + tops[k][0]) / 2);
  }
  const forced = [...block.querySelectorAll('.pb')].map(e => { const r = e.getClientRects()[0] || e.getBoundingClientRect(); return Y(r.top + r.height / 2); });
  return { items, cuts, forced, height: block.getBoundingClientRect().height / PX };
}

// The part of a measured block between two cuts, moved to page coordinates.
function place(m, from, to, x, y, out) {
  for (const i of m.items) {
    if (i.k === 'bg' || (i.k === 'line' && i.h > 0)) {
      const a = Math.max(i.y, from), b = Math.min(i.y + i.h, to);
      if (b > a) out.push({ ...i, x: i.x + x, x1: i.x1 + x, x2: i.x2 + x, y: a - from + y, h: b - a });
    } else {
      const mid = i.deco ?? (i.k === 'line' ? i.y : i.y + i.h / 2);
      const inside = i.k === 'line' && i.edge ? i.y >= from - 0.6 && i.y <= to + 0.6 : mid >= from && mid < to;
      if (inside) out.push({ ...i, x: i.x + x, x1: i.x1 + x, x2: i.x2 + x, y: i.y - from + y });
    }
  }
}

export async function convert(file, stopped = () => false, progress = () => {}) {
  await setup(); progress(5);
  const model = await readDocx(file); progress(15);
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;contain:layout style';
  const root = host.attachShadow({ mode: 'open' }); const style = document.createElement('style'); style.textContent = BASE_CSS; root.append(style); document.body.append(host);
  const check = () => { if (stopped()) throw new DOMException('Cancelled', 'AbortError'); };
  try {
    await face('naskh'); // fallback for Arabic letters everywhere
    const sheet = width => { const d = document.createElement('div'); d.className = 'page'; d.style.width = width + 'pt'; root.append(d); return d; };
    const prepare = async (holder) => { await dress(holder); await Promise.all([...holder.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); setTabs(holder, model.tabStop); };
    const pages = [];
    let page = null, y = 0, previous = null, col = 0, colTop = 0, lowest = 0;

    for (const [si, s] of model.sections.entries()) {
      check();
      const full = s.width - s.left - s.right, width = (full - s.colGap * (s.cols - 1)) / s.cols;
      // headers and footers
      const parts = {};
      for (const kind of ['header', 'footer']) for (const [type, list] of Object.entries(s[kind])) {
        const holder = sheet(full); holder.append(...list); await prepare(holder);
        parts[kind + type] = { holder, height: holder.getBoundingClientRect().height / PX };
      }
      const which = (kind, first, number) => parts[kind + (first && s.titlePage ? 'first' : s.evenOdd && number % 2 === 0 ? 'even' : 'default')];
      let firstOfSection = true;
      const newPage = () => {
        const number = pages.length + 1, header = which('header', firstOfSection, number), footer = which('footer', firstOfSection, number);
        const top = header ? Math.max(s.top, s.headerAt + header.height) : s.top, bottom = footer ? Math.max(s.bottom, s.footerAt + footer.height) : s.bottom;
        page = { s, items: [], header, footer, top, limit: s.height - bottom, used: false };
        pages.push(page); y = top; col = 0; colTop = top; lowest = top; previous = null; firstOfSection = false;
        if (pages.length > 2000) throw Error('This document is too long to convert on this device.');
      };
      if (si === 0 || !s.continuous || page.s.width !== s.width || page.s.height !== s.height) newPage(); else { firstOfSection = false; y = Math.max(y, lowest); col = 0; colTop = y; lowest = y; }
      let limit = null, evenFrom = () => {};
      // next column if there is one, otherwise next page
      const advance = () => { if (col < s.cols - 1) { col++; y = colTop; previous = null; } else { limit = null; newPage(); evenFrom(); } };

      const holder = sheet(width); holder.append(...s.blocks); await prepare(holder);
      const measured = [];
      for (const [k, block] of s.blocks.entries()) { if (k % 40 === 0) { check(); progress(15 + Math.round((si + k / s.blocks.length) / model.sections.length * 55)); await tick(); } measured.push({ block, ...measure(block) }); }

      // Word evens out the columns when the next section continues on the same page.
      const next = model.sections[si + 1];
      let at = 0;
      if (s.cols > 1 && next?.continuous) evenFrom = () => {
        const total = measured.slice(at).reduce((a, m) => a + m.height + (+m.block.dataset.before || 0) + (+m.block.dataset.after || 0), 0);
        const even = colTop + total / s.cols + 8; limit = even < page.limit ? even : null;
      };
      evenFrom();
      for (const [k, m] of measured.entries()) {
        const b = m.block, d = b.dataset, isTable = b.tagName === 'TABLE';
        at = k;
        if (d.pageBreakBefore && page.used) { limit = null; newPage(); }
        const same = previous && d.ctx !== undefined && previous.dataset.ctx === d.ctx;
        let before = same ? 0 : +d.before || 0;
        if (same) y -= +previous.dataset.after || 0;
        const after = +d.after || 0;
        // keep a heading with the first line of what follows
        if (d.keepNext && page.used) {
          let need = before + m.height + after, j = k + 1;
          while (measured[j]?.block.dataset.keepNext) { need += measured[j].height + (+measured[j].block.dataset.before || 0) + (+measured[j].block.dataset.after || 0); j++; }
          const next = measured[j]; if (next) need += (+next.block.dataset.before || 0) + (next.cuts[1] ?? next.height);
          if (y + need > (limit ?? page.limit) && need < page.limit - page.top) advance();
        }
        // Word drops the space above a paragraph that starts a page.
        if (!page.used && k > 0) before = 0;
        y += before;
        let x = s.left + col * (width + s.colGap);
        const next_ = () => { advance(); x = s.left + col * (width + s.colGap); };
        const bottom = () => Math.min(page.limit, limit ?? page.limit);
        let from = 0;
        const header = isTable ? [...b.querySelectorAll(':scope>tbody>tr[data-header]')] : [];
        const headerHeight = header.length ? (header[header.length - 1].getBoundingClientRect().bottom - b.getBoundingClientRect().top) / PX : 0;
        const forced = [...m.forced].sort((a, c) => a - c);
        for (let guard = 0; guard < 5000; guard++) {
          const room = bottom() - y, stop = forced.find(f => f > from);
          // lines before an explicit page break
          let end = stop !== undefined ? [...m.cuts.filter(c => c > from && c <= stop + 0.5)].pop() ?? stop : m.height;
          if (end - from <= room + 0.5) {
            place(m, from, stop !== undefined ? end : m.height + 0.6, x, y, page.items); page.used = true;
            if (stop === undefined) { y += m.height - from; break; }
            forced.splice(forced.indexOf(stop), 1); from = end; limit = null; newPage(); x = s.left;
            // nothing but the paragraph mark left after the break: it takes no line of its own
            if (!m.items.some(i => (i.k === 'text' || i.k === 'img') && i.y + i.h / 2 >= from)) break;
            continue;
          }
          let fits = m.cuts.filter(c => c > from && c - from <= room);
          if (!isTable && !d.nowidow) {
            const rest = c => m.cuts.filter(q => q > c).length + 1;
            if (fits.length && rest(fits[fits.length - 1]) < 2) fits.pop();
            if (from === 0 && fits.length === 1) fits = [];
          }
          if (d.keepLines && m.height <= page.limit - page.top && from === 0 && page.used) fits = [];
          let cut = fits[fits.length - 1];
          if (cut === undefined) {
            if (y > colTop + 0.5 || (page.used && s.cols === 1)) { next_(); if (from > 0 && headerHeight) { place(m, 0, headerHeight, x, y, page.items); y += headerHeight; } continue; }
            cut = from + Math.max(24, room); // taller than a page: split where the page ends
          }
          place(m, from, cut, x, y, page.items); page.used = true; lowest = Math.max(lowest, y + cut - from); from = cut;
          if (from >= m.height - 0.5) break;
          next_(); if (headerHeight && from > headerHeight) { place(m, 0, headerHeight, x, y, page.items); y += headerHeight; }
        }
        y += after; previous = b; lowest = Math.max(lowest, y);
      }
      holder.remove();
      // headers and footers are placed once the number of pages is known
      for (const p of pages.filter(p => p.s === s)) p.measure = () => {
        for (const [part, at] of [[p.header, () => s.headerAt], [p.footer, h => s.height - s.footerAt - h]]) {
          if (!part) continue;
          root.append(part.holder);
          const m = measure(part.holder); place(m, -50, m.height + 50, s.left, at(m.height) - 50, p.items);
          part.holder.remove();
        }
      };
      for (const p of Object.values(parts)) p.holder.remove();
    }
    check(); progress(75);
    pages.forEach(p => p.measure?.());
    const bytes = await write(pages, check, progress);
    return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: file.name.replace(/\.docx?$/i, '') + '.pdf', skipped: model.skipped, pages: pages.length };
  } finally { host.remove(); model.dispose(); }
}

const hex4 = n => n.toString(16).padStart(4, '0');
const utf16 = s => { let out = ''; for (let i = 0; i < s.length; i++) out += hex4(s.charCodeAt(i)); return out; };

// Neighbouring items of one kind, so that each later shape covers what came before it.
const runs = items => items.reduce((a, i) => { const last = a[a.length - 1]; if (last && last[0].k === i.k) last.push(i); else a.push([i]); return a; }, []);

export async function write(pages, check, progress) {
  const L = window.PDFLib, pdf = await L.PDFDocument.create(), ctx = pdf.context;
  const fonts = new Map(), images = new Map();
  const fontFor = f => fonts.get(f) || fonts.set(f, { f, name: 'F' + fonts.size, ref: ctx.nextRef(), glyphs: new Map([[0, '']]) }).get(f);
  const shape = (font, text, rtl) => {
    const b = engine.hb.createBuffer(); b.addText(text); b.guessSegmentProperties(); b.setDirection(rtl ? 'rtl' : 'ltr');
    engine.hb.shape(font, b); const out = b.json(); b.destroy(); return out;
  };
  const colour = c => { if (!c) return '0 0 0'; const v = c[0] === 'r' ? c.match(/[\d.]+/g).slice(0, 3).map(Number) : [0, 2, 4].map(i => parseInt(c.replace('#', '').substr(i, 2), 16)); return v.map(x => +(x / 255 || 0).toFixed(3)).join(' '); };
  const n = v => +v.toFixed(3);

  for (const [index, p] of pages.entries()) {
    if (index % 5 === 0) { check(); progress(75 + Math.round(index / pages.length * 20)); await tick(); }
    const H = p.s.height, page = pdf.addPage([p.s.width, H]), ops = [], used = new Set(), xobjects = {}, links = [];
    // Optional per item: clip rectangle, and rotation (degrees) about a point.
    const alphas = {}, path = d => d.map(c => c.length === 2 ? `${n(c[0])} ${n(H - c[1])} ${c.first ? 'm' : 'l'}` : c.map((v, k) => n(k % 2 ? H - v : v)).join(' ') + ' c').join(' ');
    const put = (i, op) => {
      if (i.cp) op = `q ${path(i.cp)} W n ${op} Q`;
      for (const r of [].concat(i.rot || [])) { const a = r.a * Math.PI / 180, c = Math.cos(a), t = Math.sin(a), x = r.x, y = H - r.y; op = `q ${n(c)} ${n(t)} ${n(-t)} ${n(c)} ${n(x - c * x + t * y)} ${n(y - t * x - c * y)} cm ${op} Q`; }
      if (i.alpha < 1) { const key = 'A' + Math.round(i.alpha * 100); alphas[key] = { Type: 'ExtGState', ca: i.alpha, CA: i.alpha }; op = `q /${key} gs ${op} Q`; }
      ops.push(i.clip ? `q ${n(i.clip[0])} ${n(H - i.clip[1] - i.clip[3])} ${n(i.clip[2])} ${n(i.clip[3])} re W n ${op} Q` : op);
    };
    // Items marked "top" (floating pictures and charts) go over the rest.
    for (const layer of p.ordered ? runs(p.items) : [p.items.filter(i => !i.top), p.items.filter(i => i.top)]) {
    for (const i of layer.filter(i => i.k === 'bg')) put(i, `${colour(i.c)} rg ${n(i.x)} ${n(H - i.y - i.h)} ${n(i.w)} ${n(i.h)} re f`);
    for (const i of layer.filter(i => i.k === 'img')) {
      let ref = images.get(i.el.src);
      if (!ref) {
        const blob = await (await fetch(i.el.src)).blob(); let data = new Uint8Array(await blob.arrayBuffer());
        if (blob.type === 'image/jpeg') ref = (await pdf.embedJpg(data)).ref;
        else if (blob.type === 'image/png') ref = (await pdf.embedPng(data)).ref;
        else {
          const c = document.createElement('canvas'); c.width = i.el.naturalWidth || Math.round(i.w * 3); c.height = i.el.naturalHeight || Math.round(i.h * 3);
          c.getContext('2d').drawImage(i.el, 0, 0, c.width, c.height);
          ref = (await pdf.embedPng(await (await new Promise(r => c.toBlob(r))).arrayBuffer())).ref;
        }
        images.set(i.el.src, ref);
      }
      const name = 'Im' + Object.keys(xobjects).length; xobjects[name] = ref;
      put(i, `q ${n(i.flipH ? -i.w : i.w)} 0 0 ${n(i.flipV ? -i.h : i.h)} ${n(i.flipH ? i.x + i.w : i.x)} ${n(i.flipV ? H - i.y : H - i.y - i.h)} cm /${name} Do Q`);
    }
    for (const i of layer.filter(i => i.k === 'line')) put(i, `q ${colour(i.c)} RG ${n(i.w)} w ${i.dash === 'dashed' ? '[3 2] 0 d' : i.dash === 'dotted' ? '[1 2] 0 d' : ''} ${n(i.x1)} ${n(H - i.y)} m ${n(i.x2)} ${n(H - i.y - (i.h || 0))} l S Q`);
    // Filled or stroked outlines (chart bars, slices and lines).
    for (const i of layer.filter(i => i.k === 'path')) {
      const d = path(i.d);
      put(i, `q ${i.fill ? colour(i.fill) + ' rg' : ''} ${i.stroke ? `${colour(i.stroke)} RG ${n(i.w || 1)} w ${i.dash === 'dashed' ? '[4 3] 0 d' : i.dash === 'dotted' ? '[1 2] 0 d' : ''}` : ''} ${d} ${i.fill && i.stroke ? 'b' : i.fill ? 'f' : 'S'} Q`);
    }
    // Reading order: top to bottom, then along the line.
    for (const i of layer.filter(i => i.k === 'text')) {
      const str = i.field === 'PAGE' ? String(index + 1) : i.field === 'NUMPAGES' ? String(pages.length) : i.str;
      const rtl = STRONG.test(str) || (i.el?.dir === 'rtl');
      const F = fontFor(i.f), scale = i.size / i.f.upem, glyphs = shape(i.f.font, i.caps ? str.toUpperCase() : str, rtl);
      const total = glyphs.reduce((a, g) => a + g.ax, 0) * scale;
      // Small differences between the browser's width and ours are spread over the word.
      const stretch = total && (i.fit || !i.field && Math.abs(i.w / total - 1) < 0.08) ? i.w / total : 1;
      const baseline = H - (i.y + i.h * i.f.ascent / (i.f.ascent + i.f.descent));
      const starts = [...new Set(glyphs.map(g => g.cl))].sort((a, b) => a - b);
      used.add(F);
      // Glyphs come in drawing order; those of one cluster (a letter and its dots, a ligature) stay together.
      const clusters = [];
      for (const g of glyphs) { const last = clusters[clusters.length - 1]; if (last && last.cl === g.cl) last.glyphs.push(g); else clusters.push({ cl: g.cl, glyphs: [g] }); }
      let pen = i.x; const out = [];
      for (const c of clusters) {
        const text = str.slice(c.cl, starts[starts.indexOf(c.cl) + 1] ?? str.length);
        const main = c.glyphs.reduce((a, b) => (b.ax > a.ax ? b : a));
        if (!F.glyphs.get(main.g)) F.glyphs.set(main.g, text);
        for (const g of c.glyphs) if (!F.glyphs.has(g.g)) F.glyphs.set(g.g, '');
        const draw = c.glyphs.map(g => { const t = `1 0 0 1 ${n(pen + g.dx * scale * stretch)} ${n(baseline + g.dy * scale)} Tm <${hex4(g.g)}> Tj`; pen += g.ax * scale * stretch; return t; }).join(' ');
        // Where one glyph cannot say what the cluster reads, ActualText does (in drawing order, as readers expect).
        const plain = c.glyphs.length === 1 && text.length === 1 && F.glyphs.get(main.g) === text;
        out.push(plain || rtl ? draw : `/Span <</ActualText <feff${utf16(text)}>>> BDC ${draw} EMC`);
      }
      // Right-to-left words carry their text whole: slanted and joined letters cannot be read back glyph by glyph.
      const body = `BT /${F.name} ${n(i.size)} Tf ${colour(i.color)} rg ${out.join(' ')} ET`;
      put(i, rtl ? `/Span <</ActualText <feff${utf16([...str].reverse().join(''))}>>> BDC ${body} EMC` : body);
      if (i.link && /^(https?:|mailto:)/i.test(i.link)) links.push(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [i.x, H - i.y - i.h, i.x + i.w, H - i.y], Border: [0, 0, 0], A: { S: 'URI', URI: L.PDFString.of(i.link) } })));
    }
    }
    page.node.set(L.PDFName.of('Resources'), ctx.obj({ Font: Object.fromEntries([...used].map(f => [f.name, f.ref])), XObject: xobjects, ExtGState: alphas }));
    page.node.set(L.PDFName.of('Contents'), ctx.register(ctx.flateStream(ops.join('\n'))));
    if (links.length) page.node.set(L.PDFName.of('Annots'), ctx.obj(links));
  }
  for (const F of fonts.values()) embed(ctx, F);
  progress(97);
  return pdf.save();
}

// Keep only the glyphs that are used, under their original numbers.
function subset(data, glyphs) {
  const x = engine.sub, heap = () => new Uint8Array(x.memory.buffer);
  const ptr = x.malloc(data.byteLength); heap().set(new Uint8Array(data), ptr);
  const blob = x.hb_blob_create(ptr, data.byteLength, 2, 0, 0), face = x.hb_face_create(blob, 0); x.hb_blob_destroy(blob);
  const input = x.hb_subset_input_create_or_fail(), set = x.hb_subset_input_glyph_set(input);
  for (const g of glyphs) x.hb_set_add(set, g);
  x.hb_subset_input_set_flags(input, 2);
  const made = x.hb_subset_or_fail(face, input); x.hb_subset_input_destroy(input);
  let out = new Uint8Array(data);
  if (made) {
    const b = x.hb_face_reference_blob(made), at = x.hb_blob_get_data(b, 0), len = x.hb_blob_get_length(b);
    if (len) out = heap().slice(at, at + len);
    x.hb_blob_destroy(b); x.hb_face_destroy(made);
  }
  x.hb_face_destroy(face); x.free(ptr);
  return out;
}

function embed(ctx, F) {
  const L = window.PDFLib, f = F.f, k = 1000 / f.upem, ids = [...F.glyphs.keys()].sort((a, b) => a - b);
  const view = new DataView(f.data); let hmtx = 0, metrics = 0;
  for (let t = 0; t < view.getUint16(4); t++) { const o = 12 + t * 16, tag = String.fromCharCode(...new Uint8Array(f.data, o, 4)); if (tag === 'hmtx') hmtx = view.getUint32(o + 8); if (tag === 'hhea') metrics = view.getUint16(view.getUint32(o + 8) + 34); }
  const advance = g => view.getUint16(hmtx + 4 * Math.min(g, metrics - 1)) * k;
  const data = subset(f.data, ids), name = 'AAAAAA+' + f.name;
  const fileRef = ctx.register(ctx.flateStream(data, { Length1: data.length }));
  const descriptor = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: name, Flags: 4, FontBBox: [-500, -500, 1500, 1500], ItalicAngle: 0, Ascent: f.ascent * 1000, Descent: -f.descent * 1000, CapHeight: 700, StemV: 80, FontFile2: fileRef }));
  const child = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, CIDSystemInfo: { Registry: L.PDFString.of('Adobe'), Ordering: L.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: descriptor, CIDToGIDMap: 'Identity', W: ids.flatMap(g => [g, [advance(g)]]) }));
  // Dots and marks carry no letter of their own.
  const pairs = ids.filter(g => g).map(g => `<${hex4(g)}> <${utf16(F.glyphs.get(g) || '\u200b')}>`);
  let cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
  for (let i = 0; i < pairs.length; i += 100) cmap += `${Math.min(100, pairs.length - i)} beginbfchar\n${pairs.slice(i, i + 100).join('\n')}\nendbfchar\n`;
  cmap += 'endcmap CMapName currentdict /CMap defineresource pop end end';
  ctx.assign(F.ref, ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [child], ToUnicode: ctx.register(ctx.flateStream(cmap)) }));
}
