// PDF to Word on the device: reading order (columns), headings, paragraphs, bold/italic, tables and pictures.
const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
// Anything XML cannot hold would make Word refuse the whole file.
const esc = s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RTL = /[\u0590-\u08FF\uFB1D-\uFEFF]/;
// Direction follows the letters, not a stray word: an English line with one Urdu word stays left to right.
const RTL_WORD = /[\u0590-\u05FF\u0620-\u064A\u066E-\u06D3\u06D5\u06FA-\u06FF\u0750-\u077F\u08A0-\u08C7\uFB1D-\uFDFF\uFE70-\uFEFC]+/g;
// Counted in words, so one long English or short Urdu word does not tip a line.
const rtlText = t => { const r = (t.match(RTL_WORD) || []).length; return r > 0 && r >= (t.match(/[A-Za-z\u00C0-\u024F]+/g) || []).length; };
// Parts sorted left to right -> reading order. Runs that go against the line's direction keep their own order.
function reading(parts, rtl) {
  if (rtl) parts.reverse();
  const against = p => rtl ? !RTL.test(p.str) && /[A-Za-z0-9]/.test(p.str) : RTL.test(p.str);
  for (let i = 0; i < parts.length; i++) {
    if (!against(parts[i])) continue;
    let end = i; for (let k = i + 1; k < parts.length; k++) { if (against(parts[k])) end = k; else if (/[A-Za-z]|[\u0620-\u06D3]/.test(parts[k].str)) break; }
    parts.splice(i, end - i + 1, ...parts.slice(i, end + 1).reverse()); i = end;
  }
  return parts;
}
// Right-to-left lines can draw "10 01 2027" first and the slashes into its gaps afterwards: put them back in place.
function unwoven(parts) {
  return parts.flatMap(p => {
    const bits = p.str.trim().split(/\s+/), rtl = RTL.test(p.str); if (bits.length < 2) return [p];
    const inside = parts.filter(q => q !== p && /^[^\p{L}\p{N}\s]+$/u.test(q.str) && q.x > p.x && q.x + q.w < p.x + p.w).sort((a, b) => a.x - b.x);
    if (inside.length !== bits.length - 1) return [p];
    // The first word of a right-to-left run is the rightmost one.
    return bits.map((str, k) => { const at = rtl ? inside.length - k : k, x = at ? inside[at - 1].x + inside[at - 1].w : p.x; return { ...p, str, x, w: (at < inside.length ? inside[at].x : p.x + p.w) - x }; });
  });
}
const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s);
});

import { colours, paint, grids, fill, strokes, decorate } from './pdf2word-grid.js';

const CJK = /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/;
const MARK = /^([•◦▪‣\-*–]|\d{1,3}[.)]|[a-zA-Z][.)]|\d+(\.\d+)+\.?)$/;
const LIST = /^([•◦▪‣\-*–]|\d{1,3}[.)])\s/;
const mult = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const median = a => a.sort((x, y) => x - y)[a.length >> 1];

// Text items in page coordinates (y grows downwards), so rotated and cropped pages read correctly.
// Characters that fonts without a proper Unicode map produce; they are not text.
const JUNK = /[\u0000-\u0008\u000B-\u001F\uE000-\uF8FF\uFFF0-\uFFFF]/g;
export const unreadable = items => { let bad = 0, all = 0; for (const it of items) { const t = it.str.replace(/\s/g, ''); all += t.length; bad += (t.match(JUNK) || []).length; } return all > 0 && bad / all > 0.3; };
// Values typed into form fields and free-text notes live in annotations, not in the page text.
export function typed(notes, vp) {
  const out = [];
  for (const a of notes) {
    if (a.hidden || a.password) continue;
    let text = '';
    if (a.subtype === 'FreeText') text = (a.textContent || []).join('\n') || a.contentsObj?.str || '';
    else if (a.subtype === 'Widget' && a.fieldType === 'Tx') text = String(a.fieldValue ?? '');
    else if (a.subtype === 'Widget' && a.fieldType === 'Ch') text = [].concat(a.fieldValue ?? []).join(', ');
    else if (a.subtype === 'Widget' && a.checkBox) text = a.fieldValue && a.fieldValue !== 'Off' ? '\u2612' : '\u2610';
    else if (a.subtype === 'Widget' && a.radioButton) text = a.fieldValue === a.buttonValue ? '\u25C9' : '\u25CB';
    if (!text.trim()) continue;
    const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect), left = Math.min(x0, x1), top = Math.min(y0, y1), h = Math.abs(y1 - y0), lines = text.split(/\r\n?|\n/);
    const size = Math.max(6, Math.min(a.defaultAppearanceData?.fontSize || 11, h));
    lines.forEach((str, k) => { if (str.trim()) out.push({ x: left + 2, y: top + (lines.length > 1 ? size * (k + 1) * 1.15 : h / 2 + size * 0.35), w: Math.min(Math.abs(x1 - x0), str.length * size * 0.5), size, str, b: false, i: false, m: false, serif: false }); });
  }
  return out;
}

// The Word font that matches a PDF font name; unknown names use the document's default.
const FAMILIES = [[/liberationsans|helvetica|nimbussan|arimo|arial(?!.*unicode)/, 'Arial'], [/liberationserif|times|nimbusrom|tinos|^cmr|lmroman/, 'Times New Roman'], [/liberationmono|courier|nimbusmon|cousine|^cmtt/, 'Courier New'],
  [/carlito|calibri/, 'Calibri'], [/caladea|cambria/, 'Cambria'], [/georgia/, 'Georgia'], [/verdana/, 'Verdana'], [/tahoma/, 'Tahoma'], [/trebuchet/, 'Trebuchet MS'], [/garamond/, 'Garamond'], [/palatino|bookantiqua/, 'Palatino Linotype'], [/segoe/, 'Segoe UI'],
  [/centurygothic/, 'Century Gothic'], [/consolas/, 'Consolas'], [/dejavusansmono/, 'DejaVu Sans Mono'], [/dejavusans/, 'DejaVu Sans'], [/dejavuserif/, 'DejaVu Serif'], [/roboto/, 'Roboto'], [/opensans/, 'Open Sans'], [/lato/, 'Lato'], [/montserrat/, 'Montserrat'], [/poppins/, 'Poppins'], [/notonastaliq/, 'Noto Nastaliq Urdu'], [/jameel/, 'Jameel Noori Nastaleeq'], [/notonaskh/, 'Noto Naskh Arabic'], [/notosansarabic/, 'Noto Sans Arabic'], [/amiri/, 'Amiri'], [/scheherazade/, 'Scheherazade New']];
const familyOf = name => { const key = name.replace(/^[A-Z]{6}\+/, '').toLowerCase().replace(/[^a-z]/g, ''); return FAMILIES.find(([re]) => re.test(key))?.[1] || ''; };

export function placed(items, view, fonts, links) {
  const flat = [], turned = [], seen = new Set();
  for (const it of items) {
    if (!it.str) continue;
    const m = mult(view, it.transform), size = Math.hypot(m[2], m[3]) || it.height || 10;
    if (!it.str.trim()) continue;
    // Some PDFs draw a word twice in the same spot to fake bold.
    const spot = it.str + '|' + Math.round(m[4]) + '|' + Math.round(m[5]); if (seen.has(spot)) continue; seen.add(spot);
    const f = fonts(it.fontName);
    // Joined letter shapes become ordinary letters, so Word can search and edit them.
    const str = /^\s*[\uE000-\uF8FF]\s*$/.test(it.str) ? '•' : it.str.replace(/[\uFB00-\uFB06\uFB50-\uFDFF\uFE70-\uFEFC]+/g, t => t.normalize('NFKC'));
    const p = { x: m[4], y: m[5], w: it.width, size, str, b: f.b, i: f.i, m: f.m, serif: f.serif, f: f.f };
    const cx = p.x + p.w / 2, cy = p.y - size * 0.3, hit = links.find(l => cx >= l.x0 && cx <= l.x1 && cy >= l.y0 && cy <= l.y1); if (hit) p.u = hit.url;
    // Sideways text (margin stamps) is kept, but outside the reading flow.
    (Math.abs(Math.atan2(m[1], m[0])) > 0.2 ? turned : flat).push(p);
  }
  return { flat, turned };
}

// Items -> segments: runs on one baseline with no wide gap between them.
export function segmentsOf(items) {
  const rows = [];
  // Big items first, so superscripts and footnote marks join their line instead of forming their own.
  for (const p of [...items].sort((a, b) => b.size - a.size || a.y - b.y)) {
    let row = rows.find(r => Math.abs(r.y - p.y) < r.size * (p.size < r.size * 0.85 ? 0.55 : 0.4));
    if (!row) rows.push((row = { y: p.y, size: p.size, parts: [] }));
    row.parts.push(p);
  }
  const out = [];
  for (const row of rows) {
    row.parts.sort((a, b) => a.x - b.x);
    // Words are counted, so the gaps between items have to count as spaces.
    const rtl = rtlText(row.parts.map((p, k) => (k && p.x - (row.parts[k - 1].x + row.parts[k - 1].w) > row.size * 0.15 ? ' ' : '') + p.str).join(''));
    if (rtl) row.parts = unwoven(row.parts.filter(p => p.str.trim()));
    row.parts.sort((a, b) => a.x - b.x);
    let seg = null;
    const close = () => {
      if (!seg) return;
      reading(seg.parts, rtl);
      const runs = []; let prev = null;
      for (const p of seg.parts) {
        const gap = prev ? Math.max(prev.x - (p.x + p.w), p.x - (prev.x + prev.w)) : 0;
        const space = prev && gap > row.size * 0.15 && !/\s$/.test(prev.str) && !/^\s/.test(p.str) ? ' ' : '';
        addRun(runs, space + p.str, p); prev = p;
      }
      // A line is as big as most of its letters, not its tallest symbol.
      const bySize = {}; seg.parts.forEach(p => { bySize[p.size] = (bySize[p.size] || 0) + p.str.length; });
      out.push({ x: seg.x, end: seg.end, y: row.y, size: Number(Object.keys(bySize).sort((a, b) => bySize[b] - bySize[a])[0]),
        mono: seg.parts.reduce((t, p) => t + (p.m ? p.str.length : -p.str.length), 0) > 0, runs, str: runs.map(r => r.t).join(''), rtl });
    };
    for (const p of row.parts) {
      const gap = seg ? p.x - seg.end : 0;
      // A bullet or section number stays with its heading; a number followed by another number is two table cells.
      const marker = seg && seg.parts.length < 3 && seg.x === row.parts[0].x && /^\s*\p{L}/u.test(p.str) && MARK.test(seg.parts.map(q => q.str).join('').trim());
      if (!seg || (gap > row.size * 1.2 && !marker)) { close(); seg = { x: p.x, end: p.x + p.w, parts: [] }; }
      seg.parts.push(p); seg.end = Math.max(seg.end, p.x + p.w);
    }
    close();
  }
  return out;
}
const STYLE = ['b', 'i', 'u', 'c', 'f', 'ul', 'st'];
function addRun(runs, t, style = {}) {
  const last = runs[runs.length - 1];
  if (last && STYLE.every(k => last[k] === style[k])) last.t += t; else runs.push(Object.assign({ t }, ...STYLE.map(k => ({ [k]: style[k] }))));
}

// Reading order: find a column gutter; lines that cross it (titles, wide captions) split the page into bands.
export function regions(segs, depth = 0) {
  // Each returned region may carry .col (0 or 1) when it is one side of a two-column band.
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
  if (!best || [best.left, best.right].some(side => side.filter(s => s.str.length >= 20 && s.end - s.x >= width * 0.18).length < 6)) {
    // Much full-width matter on top (listings, wide captions) can hide two columns lower down: look below it.
    const mid = lo + width / 2, last = depth ? Infinity : Math.max(-Infinity, ...segs.filter(s => s.x < mid - 1 && s.end > mid + 1).map(s => s.y));
    const below = segs.filter(s => s.y > last), lower = below.length >= 16 && below.length < segs.length ? regions(below) : [];
    return lower.length > 1 ? [segs.filter(s => s.y <= last), ...lower] : [segs];
  }
  const wide = segs.filter(s => s.x < best.x - 1 && s.end > best.x + 1).sort((a, b) => a.y - b.y);
  const out = []; let top = -Infinity;
  for (const stop of [...wide, null]) {
    const bottom = stop ? stop.y : Infinity, inBand = s => s.y > top && s.y <= bottom && !wide.includes(s);
    [best.left, best.right].forEach((side, col) => { const part = side.filter(inBand); if (part.length) for (const r of regions(part, depth + 1)) out.push(depth ? r : Object.assign(r, { col, gutter: best.room })); });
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
  const right = Math.max(...segs.map(s => s.end)), left = Math.min(...segs.map(s => s.x)), out = [];
  let text = null;
  const isCode = r => r?.cells.every(c => c.mono), codeLeft = Math.min(...segs.filter(c => c.mono).map(c => c.x));
  const flush = () => { if (text) out.push(text); text = null; };
  for (let i = 0; i < rows.length; i++) {
    if (isCode(rows[i])) {
      // Monospace lines are code: one paragraph each, with the original spacing rebuilt from positions.
      flush();
      const r = rows[i], runs = []; let used = 0;
      for (const c of r.cells) {
        const pad = Math.max(used ? 1 : 0, Math.round((c.x - codeLeft) / (c.size * 0.6)) - used);
        addRun(runs, ' '.repeat(pad)); c.runs.forEach(q => addRun(runs, q.t, q)); used += pad + c.str.length;
      }
      out.push({ code: true, runs, size: r.size, y: r.y, x: r.cells[0].x, lines: [{ x: r.cells[0].x, end: r.cells[r.cells.length - 1].end, y: r.y }] }); continue;
    }
    let end = i;
    while (rows[i].cells.length > 1 && rows[end + 1]?.cells.length > 1 && !isCode(rows[end + 1]) && rows[end + 1].y - rows[end].y < rows[end].size * 3.5) end++;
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
    const r = rows[i], rtl = rtlText(r.cells.map(c => c.str).join('')), cells = rtl ? [...r.cells].reverse() : r.cells, str = cells.map(c => c.str).join('    '), x = r.cells[0].x, lineEnd = r.cells[r.cells.length - 1].end;
    const runs = []; cells.forEach((c, k) => c.runs.forEach((q, j) => addRun(runs, (k && !j ? '    ' : '') + q.t, q)));
    const joins = text && Math.abs(text.size - r.size) < 1 && r.y - text.y < r.size * (rtl || RTL.test(str) || RTL.test(text.last) ? 2.2 : 1.75) && r.y > text.y && !LIST.test(str)
      && !(text.lines.length > 1 && r.y - text.y > (text.y - text.lines[0].y) / (text.lines.length - 1) * 1.3)
      && !(/[.:!?۔؟]["'”’)]?$/.test(text.last) && (rtl ? text.lastX > left + r.size * 4 || lineEnd < text.lastEnd - r.size * 0.8 && text.lines.length === 1 : text.lastEnd < right - r.size * 4 || x > text.x + r.size * 0.8))
      && rtl === text.rtl;
    if (!joins) { flush(); text = { runs, rtl, size: r.size, x, y: r.y, last: str, lastX: x, lastEnd: lineEnd, lines: [{ x, end: lineEnd, y: r.y }] }; continue; }
    const tail = text.runs[text.runs.length - 1], head = /(\p{L}+)-$/u.exec(tail.t), next = /^\p{Ll}+/u.exec(str);
    let gap = ' ';
    if (/\u00AD$/.test(tail.t)) { tail.t = tail.t.slice(0, -1); gap = ''; }
    else if (head && next) {
      // A word split across lines keeps its hyphen only if it looks like a compound: both halves are words and the joined form is not.
      const [h, t] = [head[1].toLowerCase(), next[0].toLowerCase()];
      gap = ''; if (words.has(h + t) || !(words.has(h) && words.has(t))) tail.t = tail.t.slice(0, -1);
    } else if (CJK.test(tail.t.slice(-1)) && CJK.test(str[0])) gap = '';
    addRun(text.runs, gap + runs[0].t, runs[0]); runs.slice(1).forEach(q => addRun(text.runs, q.t, q));
    text.y = r.y; text.last = str; text.lastX = x; text.lastEnd = lineEnd; text.lines.push({ x, end: lineEnd, y: r.y });
  }
  flush(); return out;
}

// links: url -> relationship id, filled while the document is written.
// Latin words and numbers inside right-to-left text get their own left-to-right run, or Word reorders them.
// Elongation marks only stretched a justified line; Word justifies by itself.
const run = (r, half, mono) => (r.t = r.t.replace(/\u0640/g, '').replace(/(^|\s)\u0644 ([\u0627\u0622\u0623\u0625])(?=\s|$)/g, '$1\u0644$2'), RTL.test(r.t) ? r.t.match(/[A-Za-z0-9\u00C0-\u024F](?:[A-Za-z0-9\u00C0-\u024F.,:\/@_+\- ]*[A-Za-z0-9\u00C0-\u024F%])?%?|[^A-Za-z0-9\u00C0-\u024F]+/g) : [r.t]).map(t => piece({ ...r, t }, half, mono)).join('');
const piece = (r, half, mono) => `<w:r><w:rPr>${mono || r.f ? `<w:rFonts w:ascii="${mono ? 'Courier New' : r.f}" w:hAnsi="${mono ? 'Courier New' : r.f}" w:cs="${mono ? 'Courier New' : r.f}"/>` : ''}${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}${r.st ? '<w:strike/>' : ''}${r.u ? '<w:color w:val="0563C1"/>' : r.c ? `<w:color w:val="${r.c}"/>` : ''}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>${r.u || r.ul ? '<w:u w:val="single"/>' : ''}${RTL.test(r.t) || r.dir && !/[A-Za-z0-9]/.test(r.t) ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(r.t)}</w:t></w:r>`;
function para(runs, size, { style, brk, code, links, shape } = {}) {
  const half = Math.max(2, Math.round(size * 2)), rtl = rtlText(runs.map(r => r.t).join(''));
  const body = runs.map(r => {
    const x = run(rtl ? { ...r, dir: true } : r, half, code); if (!r.u || !links) return x;
    if (!links.has(r.u)) links.set(r.u, 'rLink' + (links.size + 1));
    return `<w:hyperlink r:id="${links.get(r.u)}">${x}</w:hyperlink>`;
  }).join('');
  const { before = 0, line = 0, align = '', left = 0, first = 0, bullet } = shape || {};
  const spacing = code ? `<w:spacing${before ? ` w:before="${before}"` : ''} w:after="0" w:line="240" w:lineRule="auto"/>` : before || line ? `<w:spacing${before ? ` w:before="${before}"` : ''} w:after="0"${line ? ` w:line="${line}" w:lineRule="auto"` : ''}/>` : '';
  const indent = !bullet && !rtl && (left || first) ? `<w:ind${left ? ` w:left="${left}"` : ''}${first > 0 ? ` w:firstLine="${first}"` : ''}/>` : bullet ? `<w:ind w:left="${left + 360}" w:hanging="360"/>` : '';
  return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${brk ? '<w:pageBreakBefore/>' : ''}${bullet ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}${rtl ? '<w:bidi/>' : ''}${spacing}${indent}${align ? `<w:jc w:val="${align}"/>` : ''}</w:pPr>${body}</w:p>`;
}
function table({ table: rows, widths, size }, avail, links) {
  const rtl = rtlText(rows.flat(2).map(c => c.str).join(''));
  if (rtl) { rows = rows.map(r => [...r].reverse()); widths = [...widths].reverse(); }
  const k = Math.min(1.15, avail / widths.reduce((a, b) => a + b, 0) / 20) * 20, w = widths.map(v => Math.max(200, Math.floor(v * k)));
  const edge = s => `<w:${s} w:val="single" w:sz="4" w:color="999999"/>`;
  const cell = (c, i) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/></w:tcPr>${para(c.flatMap((s, j) => j ? [{ t: ' ' }, ...s.runs] : s.runs), c[0]?.size || size, { links, code: c.length > 0 && c.every(s => s.mono) })}</w:tc>`;
  return `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="${w.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${rows.map(r => `<w:tr>${r.map(cell).join('')}</w:tr>`).join('')}</w:tbl>`;
}

// Vector drawings (diagrams, charts): paths that curve, slant or form bars, grouped into boxes.
function figures(list, OPS, view, vw, vh, items = []) {
  const boxes = [], stack = []; let m = view;
  const clips = new Set([OPS.endPath, OPS.clip, OPS.eoClip]), fills = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke]);
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i], a = list.argsArray[i];
    if (fn === OPS.save) stack.push(m); else if (fn === OPS.restore) m = stack.pop() || m;
    else if (fn === OPS.transform) m = mult(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = mult(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() || m;
    else if (fn === OPS.constructPath && !clips.has(list.fnArray[i + 1])) {
      const [ops, args, mm] = a; if (!mm || !isFinite(mm[0])) continue;
      const xs = [], ys = [];
      for (const [x, y] of [[mm[0], mm[1]], [mm[2], mm[1]], [mm[0], mm[3]], [mm[2], mm[3]]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); }
      const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), art: 0, bars: [] };
      const w = box.x1 - box.x0, h = box.y1 - box.y0; if (w * h > vw * vh * 0.6) continue;
      let k = 0, px = 0, py = 0;
      for (const op of ops) {
        if (op === OPS.curveTo || op === OPS.curveTo2 || op === OPS.curveTo3) { box.art++; k += op === OPS.curveTo ? 6 : 4; px = args[k - 2]; py = args[k - 1]; }
        else if (op === OPS.moveTo) { px = args[k++]; py = args[k++]; }
        else if (op === OPS.lineTo) { const x = args[k++], y = args[k++]; if (Math.abs(x - px) > 2 && Math.abs(y - py) > 2) box.art++; px = x; py = y; }
        else if (op === OPS.rectangle) k += 4;
      }
      if (fills.has(list.fnArray[i + 1]) && w > 4 && h > 4) box.bars.push(Math.round(w) + 'x' + Math.round(h));
      boxes.push(box);
    }
  }
  if (boxes.length > 4000) return []; // dense artwork is left out rather than stalling the page
  const near = (p, q) => p.x0 <= q.x1 + 22 && q.x0 <= p.x1 + 22 && p.y0 <= q.y1 + 22 && q.y0 <= p.y1 + 22;
  const groups = [];
  for (let box of boxes) {
    for (let i = groups.length - 1; i >= 0; i--) if (near(groups[i], box)) {
      const g = groups.splice(i, 1)[0];
      box = { x0: Math.min(g.x0, box.x0), y0: Math.min(g.y0, box.y0), x1: Math.max(g.x1, box.x1), y1: Math.max(g.y1, box.y1), art: g.art + box.art, bars: g.bars.concat(box.bars) };
      i = groups.length;
    }
    groups.push(box);
  }
  // A chart of thin bars shows no curves; its many tiny labels give it away.
  const labelled = g => items.filter(p => p.size < 5.5 && p.x >= g.x0 - 6 && p.x <= g.x1 && p.y >= g.y0 - 6 && p.y <= g.y1 + 6).length >= 15;
  return groups.filter(g => g.x1 - g.x0 > 60 && g.y1 - g.y0 > 35 && (g.art >= 4 || new Set(g.bars).size >= 5 || labelled(g)));
}
// Cuts the drawings out of a render of the page; the words inside travel with the picture.
async function cut(page, found, items) {
  const scale = 2, vp = page.getViewport({ scale }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  const out = []; let rest = items;
  for (const g of found) {
    const inside = p => p.x + p.w / 2 > g.x0 - 6 && p.x + p.w / 2 < g.x1 + 6 && p.y - p.size * 0.3 > g.y0 - 6 && p.y - p.size * 0.3 < g.y1 + 6;
    const mine = rest.filter(inside);
    // A rounded box around running text is a frame, not a drawing.
    if (mine.some(p => p.str.length > 60)) continue;
    rest = rest.filter(p => !inside(p));
    for (const p of mine) { g.x0 = Math.min(g.x0, p.x); g.x1 = Math.max(g.x1, p.x + p.w); g.y0 = Math.min(g.y0, p.y - p.size); g.y1 = Math.max(g.y1, p.y + p.size * 0.25); }
    const x = Math.max(0, g.x0 - 3), y = Math.max(0, g.y0 - 3), w = Math.min(vp.width / scale, g.x1 + 3) - x, h = Math.min(vp.height / scale, g.y1 + 3) - y;
    if (w < 1 || h < 1) continue;
    const part = document.createElement('canvas'); part.width = w * scale; part.height = h * scale;
    part.getContext('2d').drawImage(c, x * scale, y * scale, w * scale, h * scale, 0, 0, part.width, part.height);
    out.push({ x, y, w, h, alt: mine.map(p => p.str).join(' ').slice(0, 2000), blob: await jpegOf(part, part.width, part.height) });
    part.width = part.height = 0;
  }
  c.width = c.height = 0; return { pics: out, rest };
}

// A ruled table as drawn: column widths, merged cells and each cell's alignment.
function gridTable({ cells, cols, rows, xs, ys, size }, avail, links, margin) {
  const k = Math.min(1, avail / (xs[cols] - xs[0]) / 20) * 20, w = Array.from({ length: cols }, (_, i) => Math.max(120, Math.floor((xs[i + 1] - xs[i]) * k)));
  const edge = s => `<w:${s} w:val="single" w:sz="4" w:color="808080"/>`, width = (c, n) => w.slice(c, c + n).reduce((a, b) => a + b, 0);
  const rtl = rtlText(cells.flatMap(q => q.items.map(i => i.str)).join(''));
  if (rtl) { cells = cells.map(q => ({ ...q, c: cols - q.c - q.cs })); w.reverse(); }
  const content = q => {
    const segs = segmentsOf(q.items).sort((a, b) => a.y - b.y || a.x - b.x), paras = [];
    for (const s of segs) {
      const last = paras[paras.length - 1], left = s.x - q.x0, right = q.x1 - s.end;
      // In a right-to-left paragraph Word counts "right" as the far (left) side.
      const align = Math.abs(left - right) < 4 && left > 8 ? 'center' : rtlText(s.str) ? (left < 9 && right > 20 ? 'right' : '') : right < 9 && left > 20 ? 'right' : '';
      // A line that wrapped because the cell was full continues its paragraph.
      const wraps = last && s.y - last.y < s.size * 1.6 && align === last.align && q.x1 - last.end < Math.max(s.size * 6, (q.x1 - q.x0) * 0.3) && !/[.:!?]$/.test(last.str) && !LIST.test(s.str);
      if (wraps) { addRun(last.runs, ' ', s.runs[0]); s.runs.forEach(r => addRun(last.runs, r.t, r)); Object.assign(last, { y: s.y, end: s.end, str: s.str }); }
      else paras.push({ runs: s.runs.map(r => ({ ...r })), size: s.size, align, y: s.y, end: s.end, str: s.str });
    }
    return paras.map(p => { const x = para(p.runs, p.size, { links }); return p.align ? x.replace('</w:pPr>', `<w:jc w:val="${p.align}"/></w:pPr>`) : x; }).join('') || '<w:p/>';
  };
  let out = `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="${width(0, cols)}" w:type="dxa"/>${!rtl && margin !== undefined && xs[0] - margin > 8 ? `<w:tblInd w:w="${Math.round((xs[0] - margin) * 20)}" w:type="dxa"/>` : ''}<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>`;
  for (let r = 0; r < rows; r++) {
    out += `<w:tr><w:trPr><w:trHeight w:val="${Math.round(Math.min(700, ys[r + 1] - ys[r]) * 20)}"/></w:trPr>`;
    for (let c = 0; c < cols;) {
      const q = cells.find(x => x.c === c && x.r <= r && r < x.r + x.rs); if (!q) { c++; continue; }
      const span = q.cs > 1 ? `<w:gridSpan w:val="${q.cs}"/>` : '', merge = q.rs > 1 ? `<w:vMerge${q.r === r ? ' w:val="restart"' : ''}/>` : '';
      out += `<w:tc><w:tcPr><w:tcW w:w="${width(c, q.cs)}" w:type="dxa"/>${span}${merge}${q.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${q.shade}"/>` : ''}</w:tcPr>${q.r === r ? content(q) : '<w:p/>'}</w:tc>`;
      c += q.cs;
    }
    out += '</w:tr>';
  }
  return out + '</w:tbl>';
}

// How a paragraph sat on its page: alignment, indent and the space above it, taken from line positions.
function shapeOf(b, box, above) {
  const { lines } = b, n = lines.length, lo = box.left, hi = box.right, mid = (lo + hi) / 2;
  const start = Math.min(...lines.map(l => l.x)), rest = n > 1 ? Math.min(...lines.slice(1).map(l => l.x)) : start, shape = {};
  if (lines.every(l => Math.abs((l.x + l.end) / 2 - mid) < 7 && l.x - lo > 18)) shape.align = 'center';
  else if (b.rtl) {
    if (n > 1 && lines.slice(0, -1).every(l => hi - l.end < 4 && l.x - lo < (n > 2 ? 4 : 1.5))) shape.align = 'both';
    else if (lines.every(l => l.x - lo < 6 && hi - l.end > (hi - lo) * 0.3)) shape.align = 'right';
  }
  else if (lines.every(l => hi - l.end < 6 && l.x - lo > (hi - lo) * 0.3)) shape.align = 'right';
  else {
    if (n > 1 && lines.slice(0, -1).every(l => hi - l.end < (n > 2 ? 4 : 1.5))) shape.align = 'both';
    if (rest - lo > 9) shape.left = Math.round((rest - lo) * 20);
    if (lines[0].x - rest > 9) shape.first = Math.round((lines[0].x - rest) * 20);
  }
  const pitch = n > 1 ? (lines[n - 1].y - lines[0].y) / (n - 1) : 0;
  const natural = b.rtl ? 1.7 : 1.15;
  if (pitch > b.size * Math.max(1.3, natural)) shape.line = Math.round(Math.min(2, pitch / (b.size * natural)) * 240);
  const gap = above === undefined ? 0 : lines[0].y - above - (pitch || b.size * 1.2);
  if (gap > 2) shape.before = Math.round(Math.min(160, gap) * 20);
  return shape;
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
    for (let p = 0; p < width * height; p++) { rgba.set(data.subarray(p * ch, p * ch + 3), p * 4); rgba[p * 4 + 3] = ch === 4 ? data[p * ch + 3] : 255; }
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


export const white = c => !new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer).some(v => v !== 0 && v !== 0xFFFFFFFF);
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
// Second opinion from pdf-lib: does this page hold drawing commands that pdf.js came back empty from?
export async function hasContent(file, n) {
  if (!window.PDFLib) await script('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
  const { PDFDocument, PDFName, PDFArray, decodePDFRawStream } = PDFLib;
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false, ignoreEncryption: true });
    const ref = doc.getPages()[n - 1].node.get(PDFName.of('Contents')); if (!ref) return false;
    const v = doc.context.lookup(ref), streams = v instanceof PDFArray ? v.asArray().map(r => doc.context.lookup(r)) : [v];
    return streams.some(st => decodePDFRawStream(st).decode().some(b => b > 32));
  } catch { return true; }
}

// Lines repeated in the top or bottom margin of most pages become a real Word header or footer.
function furniture(pages) {
  const read = pages.filter(p => p.segs?.length);
  if (read.length < 3 || read.length < pages.length || pages.some(p => Math.abs(p.w - pages[0].w) > 1 || Math.abs(p.h - pages[0].h) > 1)) return null;
  const found = new Map();
  pages.forEach((p, n) => p.segs.forEach(seg => {
    const zone = seg.y < p.h * 0.09 ? 'header' : seg.y > p.h * 0.91 ? 'footer' : ''; if (!zone || seg.str.length > 90) return;
    // Running heads stand apart from the text; a first or last body line sits one line-space away and stays.
    if (p.segs.some(o => { const gap = zone === 'header' ? o.y - seg.y : seg.y - o.y; return gap > seg.size * 0.5 && gap < seg.size * 2.2; })) return;
    const key = zone + '|' + seg.str.replace(/\d+/g, '#') + '|' + Math.round(seg.y / 6);
    (found.get(key) || found.set(key, { zone, all: [] }).get(key)).all.push({ n, seg });
  }));
  const out = { header: [], footer: [], first: false, start: null };
  for (const { zone, all } of found.values()) {
    const on = new Set(all.map(a => a.n));
    if (on.size < Math.max(3, Math.ceil(pages.length * 0.8) - 1) || on.size !== all.length) continue;
    // Each number must either never change or count along with the pages.
    const nums = all.map(a => (a.seg.str.match(/\d+/g) || []).map(Number));
    const kinds = nums[0].map((v, i) => nums.every(x => x[i] === v) ? 'same' : nums.every((x, k) => x[i] - all[k].n === v - all[0].n) ? 'page' : null);
    if (kinds.includes(null)) continue;
    const at = kinds.indexOf('page'), start = at < 0 ? null : nums[0][at] - all[0].n;
    if (start !== null) { if (start < 0 || (out.start !== null && out.start !== start)) continue; out.start = start; }
    if (!on.has(0)) out.first = true;
    out[zone].push({ seg: all[0].seg, kinds });
    all.forEach(a => pages[a.n].segs.splice(pages[a.n].segs.indexOf(a.seg), 1));
  }
  return out.header.length || out.footer.length ? out : null;
}

export async function convert(file, stopped, progress = () => {}, { language } = {}) {
  const [lib] = await Promise.all([import(PDFJS + 'pdf.min.mjs'), zipLib()]);
  lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const damaged = () => Error('This PDF is too damaged to read. Try Repair PDF first.');
  const assets = PDFJS.replace('build/', '');
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/' }).promise
    .catch(e => { throw e?.name === 'InvalidPDFException' ? damaged() : e; });
  const zip = new JSZip(), rels = [], pages = [], tally = {}, families = {}, links = new Map(), words = new Set(), cache = new Map(); let real; let count = 0, scanned = 0, ocr = null, width = 1, failed = null; const inflight = new Set();
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw Error('cancelled');
      progress((n - 1) / doc.numPages * 95);
      // A page that cannot be read stops the job: never hand back a document with pages missing.
      const page = await doc.getPage(n).catch(() => { throw damaged(); }), vp = page.getViewport({ scale: 1 });
      let content = await page.getTextContent(), seen = {}, from = page, slanted = false;
      if (content.items.some(it => RTL.test(it.str)) && (content.items.map(it => it.str).join('').match(JUNK) || []).length) {
        await page.getOperatorList();
        slanted = content.items.some(it => page.commonObjs.has(it.fontName) && /nastaliq|nastaleeq/i.test(page.commonObjs.get(it.fontName).name || ''));
      }
      // Urdu and Arabic are read from a copy that keeps their real letters (see pdf2word-text.js).
      if (content.items.some(it => RTL.test(it.str) || /[\u0000-\u0008\u000E-\u001F]/.test(it.str))) {
        if (real === undefined) real = await import('./pdf2word-text.js').then(m => file.arrayBuffer().then(m.textCopy)).then(b => b && lib.getDocument({ data: b, isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/' }).promise).catch(() => null);
        if (real) {
          const other = await real.getPage(n), copied = await other.getTextContent();
          if (!(await import('./pdf2word-text.js')).flipped(content, copied)) { from = other; content = copied; content.items.forEach(it => { it.str = it.str.replace(/\u200B/g, ''); }); await from.getOperatorList(); }
        }
      }
      // Scanned pages are rendered whole, so their drawing commands are not decoded twice.
      // A text layer of unmapped glyphs is worse than none: such a page is read like a scan.
      if (unreadable(content.items)) content.items = [];
      const all_ = content.items.map(it => it.str).join(''), broken = RTL.test(all_) && (all_.match(JUNK) || []).length > all_.replace(/\s/g, '').length * 0.03
        // Nastaliq stacks letters on a slant; where its letter map is incomplete the words come out wrong.
        || slanted;
      if (broken) content.items = [];
      if (content.items.some(it => RTL.test(it.str))) { content = await from.getTextContent({ disableNormalization: true }); content.items.forEach(it => { it.str = it.str.replace(/\u200B/g, ''); }); }
      const list = content.items.some(it => it.str.trim()) ? await page.getOperatorList() : null;
      const fonts = id => seen[id] || (seen[id] = (() => {
        const f = from.commonObjs.has(id) ? from.commonObjs.get(id) : null, name = f?.name || '';
        const family = content.styles[id]?.fontFamily;
        return { f: familyOf(name), b: !!f?.bold || /bold|black|heavy|-medi|demi/i.test(name), i: !!f?.italic || /italic|oblique|ital$/i.test(name), m: family === 'monospace' || /mono|courier|consol|cmtt|inconsolata/i.test(name), serif: family === 'serif' || /times|roman|nimbusrom|^([A-Z]{6}\+)?(cm|lm)r|serif(?!.*sans)|georgia|garamond|minion|cambria/i.test(name) };
      })());
      const notes = await page.getAnnotations();
      const areas = notes.filter(a => a.subtype === 'Link' && /^(https?|mailto):/i.test(a.url || '')).map(a => { const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect); return { url: a.url, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) }; });
      let { flat, turned } = placed(content.items, vp.transform, fonts, areas); const out = { w: vp.width, h: vp.height, items: [] };
      // Without page text the page is read as a picture, which already shows the field values.
      if (flat.length) flat.push(...typed(notes, vp));
      pages.push(out);
      if (!flat.length && !turned.length) {
        // A scanned page: read its text; where that is not reliable, keep the page as a picture so nothing is lost.
        const big = page.getViewport({ scale: Math.min(2.4, 2400 / Math.max(vp.width, vp.height)) });
        const c = document.createElement('canvas'); c.width = big.width; c.height = big.height; await page.render({ canvasContext: c.getContext('2d'), viewport: big }).promise;
        // A white result is either a blank page or one whose content could not be decoded.
        if (white(c) && !(await page.getOperatorList()).fnArray.length && await hasContent(file, n)) throw damaged();
        const first = !ocr;
        if (first) { const m = await import('./pdf2word-ocr.js'); ocr = m.reader(language); width = m.lanes(); }
        // A drawn page with unusable fonts still has its diagrams as vectors: lift them out whole before reading.
        const lifted = [];
        for (const g of figures(await page.getOperatorList(), lib.OPS, vp.transform, vp.width, vp.height)) {
          const x = Math.max(0, g.x0 - 3), y = Math.max(0, g.y0 - 3), w = Math.min(vp.width, g.x1 + 3) - x, h = Math.min(vp.height, g.y1 + 3) - y; if (w < 1 || h < 1) continue;
          const part = document.createElement('canvas'); part.width = w * big.scale; part.height = h * big.scale;
          part.getContext('2d').drawImage(c, x * big.scale, y * big.scale, part.width, part.height, 0, 0, part.width, part.height);
          lifted.push({ x, y, w, h, blob: await jpegOf(part, part.width, part.height) }); part.width = part.height = 0;
        }
        // The whole page is kept for the fallback; the reader gets a copy with the diagrams blanked.
        let text = c;
        if (lifted.length) { text = document.createElement('canvas'); text.width = c.width; text.height = c.height; const g = text.getContext('2d'); g.drawImage(c, 0, 0); g.fillStyle = '#fff'; for (const a of lifted) g.fillRect(a.x * big.scale, a.y * big.scale, a.w * big.scale, a.h * big.scale); }
        page.cleanup();
        const job = (async () => {
        // OCR can change digits and letters, so a page whose own text is broken stays a picture.
        const read = white(c) || broken ? null : await ocr.read(text, big.scale);
        if (read) {
          const crops = [];
          for (const a of read.areas) {
            const part = document.createElement('canvas'); part.width = a.w * big.scale; part.height = a.h * big.scale;
            part.getContext('2d').drawImage(read.page, a.x * big.scale, a.y * big.scale, part.width, part.height, 0, 0, part.width, part.height);
            crops.push({ ...a, blob: await jpegOf(part, part.width, part.height) }); part.width = part.height = 0;
          }
          for (const p of read.items) { const s = Math.round(p.size); tally[s] = (tally[s] || 0) + p.str.length; words.add(p.str.toLowerCase().replace(/[^\p{L}]/gu, '')); }
          Object.assign(out, { segs: segmentsOf(read.items), pics: crops.concat(lifted), turned: [] });
        } else { out.items.push({ pic: { blob: await jpegOf(c, c.width, c.height), w: vp.width, h: vp.height } }); scanned++; }
        c.width = c.height = text.width = text.height = 0;
        })().catch(e => { failed = failed || e; }).finally(() => inflight.delete(job));
        inflight.add(job);
        // The first page settles the language; after that keep one page per lane in flight.
        if (first) await job; else if (inflight.size >= width) await Promise.race(inflight);
        if (failed) throw failed;
        continue;
      }
      for (const p of flat) { const s = Math.round(p.size); tally[s] = (tally[s] || 0) + p.str.length; families[p.serif] = (families[p.serif] || 0) + p.str.length; }
      const all = flat;
      flat = paint(flat, list ? colours(list, lib.OPS, vp.transform) : []);
      const tables = [];
      const drawing = list ? strokes(list, lib.OPS, vp.transform) : { lines: [], boxes: [] };
      flat = decorate(flat, drawing.lines);
      for (const g of grids(drawing)) {
        const t = fill(g, flat); if (!t) continue;
        flat = flat.filter(p => !t.used.has(p));
        tables.push({ ...g, ...t, size: median([...t.used].map(p => p.size)) });
      }
      let pics = await pictures(page, list, lib.OPS, vp.transform, cache);
      // A searchable scan: the full-page photo would only repeat the text.
      if (all.reduce((t, p) => t + p.str.length, 0) > 100) pics = pics.filter(p => p.w * p.h < vp.width * vp.height * 0.85);
      const drawn = figures(list || { fnArray: [] }, lib.OPS, vp.transform, vp.width, vp.height, all).filter(f => !tables.some(t => f.x0 < t.x + t.w && f.x1 > t.x && f.y0 < t.y + t.h && f.y1 > t.y));
      if (drawn.length) { const made = await cut(page, drawn, flat); flat = made.rest;
        pics = pics.filter(p => !made.pics.some(g => p.x + p.w / 2 > g.x && p.x + p.w / 2 < g.x + g.w && p.y + p.h / 2 > g.y && p.y + p.h / 2 < g.y + g.h)).concat(made.pics); }
      // Words seen anywhere in the document decide how split words are joined, so layout waits for the last page.
      for (const p of flat) for (const w of p.str.split(/[^\p{L}]+/u).slice(0, /\p{L}-$/u.test(p.str) ? -2 : undefined)) if (w) words.add(w.toLowerCase());
      Object.assign(out, { segs: segmentsOf(flat), pics, turned, tables });
      page.cleanup();
    }
    await Promise.all(inflight);
    if (failed) throw failed;
    if (stopped()) throw Error('cancelled');
  } finally { doc.destroy(); real?.destroy(); ocr?.close(); }
  const running = furniture(pages);
  for (const out of pages) {
    const { segs, pics, turned, tables = [] } = out; if (!segs) continue;
      for (const region of regions(segs)) {
      if (region.length) out.items.push(...blocks(region, words).map(x => Object.assign(x, { col: region.col, gutter: region.gutter, left: Math.min(...region.map(c => c.x)), right: Math.max(...region.map(c => c.end)) })));
    }
    // Ruled tables and pictures go before the first block below them in their own column.
    for (const t of tables.sort((a, b) => a.y - b.y)) {
      const at = out.items.findIndex(b => !b.pic && !b.grid && b.y > t.y && (b.left === undefined || (b.left < t.x + t.w && b.right > t.x)));
      const host = out.items[at < 0 ? out.items.length - 1 : at], wide = host?.col !== undefined && t.w > (host.right - host.left) * 1.3;
      out.items.splice(at < 0 ? out.items.length : at, 0, { grid: t, y: t.y, col: wide ? undefined : host?.col, gutter: host?.gutter });
    }
    for (const pic of pics.sort((a, b) => a.y - b.y)) {
      const at = out.items.findIndex(b => !b.pic && b.y > pic.y && !(b.grid && b.y < pic.y) && (b.left === undefined || (b.left < pic.x + pic.w && b.right > pic.x)));
      const host = out.items[at < 0 ? out.items.length - 1 : at];
      // A picture wider than its column spans the page.
      const wide = host?.col !== undefined && pic.w > (host.right - host.left) * 1.3;
      out.items.splice(at < 0 ? out.items.length : at, 0, { pic, col: wide ? undefined : host?.col, gutter: host?.gutter });
    }
    for (const t of turned.length ? segmentsOfTurned(turned) : []) out.items.push(t);
  }

  const body = Number(Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]) || 11;
  // Margins follow the source, so about the same amount of text fits on a page.
  const edges = pages.filter(p => p.segs?.length).map(p => [Math.min(...p.segs.map(c => c.x)), p.w - Math.max(...p.segs.map(c => c.end)), Math.min(...p.segs.map(c => c.y - c.size)), p.h - Math.max(...p.segs.map(c => c.y))]);
  const sides = [0, 1, 2, 3].map(k => edges.length ? median(edges.map(e => e[k])) : 36);
  // A short page says nothing about its right margin: never make it wider than the left one.
  sides[1] = Math.min(sides[1], sides[0]);
  const [mLeft, mRight, mTop, mBottom] = sides.map((v, k) => Math.round(Math.min(k < 2 ? 108 : 72, Math.max(18, v - (k > 1 ? 14 : 0))) * 20));
  const twips = v => Math.min(31680, Math.max(2880, Math.round(v * 20))), sizeOf = p => twips(p.w) + 'x' + twips(p.h);
  // Header and footer parts, referenced by the first section; later sections inherit them.
  const parts = [];
  if (running) for (const zone of ['header', 'footer']) {
    if (!running[zone].length) continue;
    const lines = new Map();
    for (const item of running[zone]) { const y = Math.round(item.seg.y / 4); (lines.get(y) || lines.set(y, []).get(y)).push(item); }
    const field = (size, r) => `<w:fldSimple w:instr=" PAGE ">${run({ ...r, t: String(running.start) }, size)}</w:fldSimple>`;
    const body = [...lines.values()].map(line => {
      line.sort((a, b) => a.seg.x - b.seg.x);
      const tabs = line.map(({ seg }) => `<w:tab w:val="left" w:pos="${Math.max(0, Math.round(seg.x * 20) - mLeft)}"/>`).join('');
      return `<w:p><w:pPr><w:tabs>${tabs}</w:tabs></w:pPr>${line.map(({ seg, kinds }) => {
        const size = Math.round(seg.size * 2); let n = 0;
        return '<w:r><w:tab/></w:r>' + seg.runs.map(r => r.t.split(/(\d+)/).map((t, i) => i % 2 && kinds[n++] === 'page' ? field(size, r) : t ? run({ ...r, t }, size) : '').join('')).join('');
      }).join('')}</w:p>`;
    }).join('');
    parts.push({ zone, id: 'rPart' + zone, body });
  }
  const references = parts.map(p => `<w:${p.zone}Reference w:type="default" r:id="${p.id}"/>`).join('');
  const section = (x, first) => `<w:sectPr>${first ? references : ''}<w:type w:val="${x.type}"/><w:pgSz w:w="${twips(x.page.w)}" w:h="${twips(x.page.h)}"${x.page.w > x.page.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mTop}" w:right="${mRight}" w:bottom="${mBottom}" w:left="${mLeft}" w:header="${running?.header.length ? Math.round(Math.max(8, running.header[0].seg.y - running.header[0].seg.size) * 20) : 360}" w:footer="${running?.footer.length ? Math.round(Math.max(8, x.page.h - running.footer[0].seg.y - 3) * 20) : 360}"/>${first && running?.start != null ? `<w:pgNumType w:start="${running.start}"/>` : ''}${x.two ? `<w:cols w:num="2" w:space="${x.space}"/>` : ''}${first && running?.first ? '<w:titlePg/>' : ''}</w:sectPr>`;
  const media = new Map(); let drawing = 0;
  const picture = ({ blob, w, h, alt }, page, avail, brk) => {
    let m = media.get(blob);
    if (!m) { m = ++count; media.set(blob, m); zip.file(`word/media/i${m}.jpg`, blob); rels.push(`<Relationship Id="rId${m + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/i${m}.jpg"/>`); }
    const k = Math.min(1, avail / 20 / w, (twips(page.h) - mTop - mBottom - 400) / 20 / h), cx = Math.round(w * k * 12700), cy = Math.round(h * k * 12700), id = ++drawing;
    const descr = alt ? ` descr="${esc(alt).replace(/"/g, '&quot;')}"` : '';
    return `<w:p><w:pPr>${brk ? '<w:pageBreakBefore/>' : ''}<w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"${descr}/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="i${m}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${m + 1}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  // A section is a run of paragraphs sharing paper size and column count.
  const sections = [];
  pages.forEach((page, n) => {
    let now = sections[sections.length - 1];
    const newPaper = !now || sizeOf(now.page) !== sizeOf(page);
    let brk = n > 0;
    const open = (two, space) => {
      const type = brk || newPaper && !now?.xml.length ? 'nextPage' : 'continuous';
      sections.push((now = { page, two, space, type, xml: [] })); brk = false;
    };
    const columns = page.items.some(b => b.col !== undefined);
    // Plain pages of one size share a section and break with "page break before".
    if (newPaper || columns || now.two) open(false, 0);
    let side = 0;
    if (brk && (!page.items.length || page.items[0].table || page.items[0].grid)) { now.xml.push('<w:p><w:pPr><w:pageBreakBefore/></w:pPr></w:p>'); brk = false; }
    let above;
    // A full or two-column page has no room to spare: extra spacing there would spill onto another page.
    const ys = (page.segs || []).map(c => c.y), tight = columns || (ys.length > 0 && Math.max(...ys) - Math.min(...ys) > page.h * 0.66);
    for (const b of page.items) {
      const two = b.col !== undefined;
      if (two !== now.two) { open(two, two ? Math.round(Math.min(48, Math.max(12, b.gutter || 18)) * 20) : 0); side = 0; }
      const full = twips(page.w) - mLeft - mRight, avail = now.two ? (full - now.space) / 2 : full;
      let x;
      if (b.pic) x = picture(b.pic, page, avail, brk);
      else if (b.grid) x = gridTable(b.grid, avail, links, now.two ? undefined : mLeft / 20) + '<w:p/>';
      else if (b.table) x = table(b, avail, links) + '<w:p/>';
      else {
        const length = b.runs.reduce((t, r) => t + r.t.length, 0);
        const style = !b.code && b.size > body * 1.2 && length < 200 ? (b.size > body * 1.7 ? 'Heading1' : 'Heading2') : '';
        let shape, runs = b.runs;
        if (b.lines && b.code) shape = { before: tight ? 0 : shapeOf(b, { left: b.x, right: b.lines[0].end }, above).before };
        else if (b.lines) {
          // Columns are measured against themselves, full-width text against the page's text box.
          const box = now.two ? { left: b.left, right: b.right } : { left: Math.min(sides[0], mLeft / 20), right: page.w - Math.min(sides[1], mRight / 20) };
          shape = shapeOf(b, box, brk ? undefined : above);
          if (tight) { delete shape.line; shape.before = columns ? 0 : Math.min(shape.before || 0, 60); }
          // A drawn bullet becomes a real Word list item.
          const whole = runs.map(r => r.t).join(''), mark = /^[•◦▪‣]\s+/.exec(whole);
          if (mark && !RTL.test(whole)) {
            // The bullet may sit in its own run (a symbol font), so it is cut across runs.
            let cut = mark[0].length; runs = runs.map(r => { const t = r.t.slice(cut); cut = Math.max(0, cut - r.t.length); return { ...r, t }; }).filter(r => r.t); delete shape.align; shape.bullet = true; shape.left = Math.max(0, Math.round((b.x - box.left) * 20)); }
        }
        x = para(runs, b.size, { style, brk, code: b.code, links, shape });
      }
      // Narrow columns: 0.1pt tighter letters keep the line breaks close to the source.
      if (two && !b.code) x = x.replaceAll('<w:sz ', '<w:spacing w:val="-2"/><w:sz ');
      if (two && b.col === 1 && side === 0) x = '<w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="column"/></w:r></w:p>' + x;
      if (two) side = b.col;
      above = b.lines ? b.y : b.grid ? b.grid.y + b.grid.h : undefined;
      now.xml.push(x); brk = false;
    }
  });
  // A source that splits words at line ends fits more on a line, so Word must hyphenate too.
  // English only: the rules of one language break the words of another.
  const lines = pages.flatMap(p => (p.segs || []).map(c => c.runs.map(r => r.t).join('').trim()));
  const spoken = lines.join(' ').toLowerCase().split(/\s+/);
  const hyphenate = lines.filter(t => /[a-z]-$/.test(t)).length >= 5 && spoken.filter(w => w === 'the' || w === 'and').length > spoken.length * 0.03;
  // Every section but the last is closed by a sectPr inside its final paragraph.
  const xml = sections.map((x, i) => {
    if (i === sections.length - 1) return x.xml.join('');
    const tiny = `<w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/>${section(x, i === 0)}</w:pPr></w:p>`;
    return x.xml.join('') + tiny;
  });
  const serif = (families.true || 0) > (families.false || 0), font = serif ? 'Times New Roman' : 'Arial';
  progress(97);
  const W = 'http://schemas.openxmlformats.org/', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  zip.file('word/numbering.xml', `${head}<w:numbering xmlns:w="${W}wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  for (const p of parts) {
    const tag = p.zone === 'header' ? 'hdr' : 'ftr';
    zip.file(`word/${p.zone}.xml`, `${head}<w:${tag} xmlns:w="${W}wordprocessingml/2006/main">${p.body}</w:${tag}>`);
  }
  const style = (id, name, size) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:rPr><w:sz w:val="${size}"/></w:rPr></w:style>`;
  if (hyphenate) zip.file('word/settings.xml', `${head}<w:settings xmlns:w="${W}wordprocessingml/2006/main"><w:autoHyphenation/></w:settings>`);
  zip.file('[Content_Types].xml', `${head}<Types xmlns="${W}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>${parts.map(p => `<Override PartName="/word/${p.zone}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${p.zone}+xml"/>`).join('')}${hyphenate ? '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' : ''}</Types>`);
  zip.file('_rels/.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="${W}officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${hyphenate ? `<Relationship Id="rIdSet" Type="${W}officeDocument/2006/relationships/settings" Target="settings.xml"/>` : ''}${parts.map(p => `<Relationship Id="${p.id}" Type="${W}officeDocument/2006/relationships/${p.zone}" Target="${p.zone}.xml"/>`).join('')}${rels.join('')}${[...links].map(([url, id]) => `<Relationship Id="${id}" Type="${W}officeDocument/2006/relationships/hyperlink" Target="${esc(url).replace(/"/g, '%22')}" TargetMode="External"/>`).join('')}</Relationships>`);
  zip.file('word/styles.xml', `${head}<w:styles xmlns:w="${W}wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${hyphenate ? '<w:lang w:val="en-US"/>' : ''}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0"/><w:ind w:firstLine="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Heading1', 'heading 1', 36)}${style('Heading2', 'heading 2', 28)}</w:styles>`);
  zip.file('word/document.xml', `${head}<w:document xmlns:w="${W}wordprocessingml/2006/main" xmlns:r="${W}officeDocument/2006/relationships" xmlns:wp="${W}drawingml/2006/wordprocessingDrawing" xmlns:a="${W}drawingml/2006/main" xmlns:pic="${W}drawingml/2006/picture"><w:body>${xml.join('')}${section(sections[sections.length - 1], sections.length === 1)}</w:body></w:document>`);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 }, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { blob, filename: file.name.replace(/\.pdf$/i, '') + '.docx', scanned };
}
