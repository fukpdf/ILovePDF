// Excel to PDF on the device. Cells are placed from the workbook's own sizes and page setup;
// text is shaped by HarfBuzz and written by the Word to PDF writer, so it stays real text.
import { setup, face, measure, write } from './word2pdf.js';
import { fontKey } from './word2pdf-read.js';
import { readXlsx, range, tint } from './excel2pdf-read.js';
import { drawChart } from './excel2pdf-chart.js';

const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(Error('A converter file could not be loaded. Check your connection once and try again.')); }; document.head.append(s); });
const tick = () => new Promise(r => setTimeout(r));
const ARABIC = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const STRONG = /[A-Za-z\u00C0-\u024F]|([\u05D0-\u05EA\u0620-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFC])/;
const rtlText = s => !!STRONG.exec(s)?.[1];
const PAD = 2;

export async function convert(file, stopped = () => false, progress = () => {}) {
  const engine = await setup();
  if (!window.JSZip) await script('/vendor/jszip@3.10.1/dist/jszip.min.js');
  if (!window.XLSX) await script('/vendor/xlsx@0.18.5/dist/xlsx.full.min.js');
  const check = () => { if (stopped()) throw new DOMException('Cancelled', 'AbortError'); };
  let buffer = await file.arrayBuffer(); const notes = [];
  // The old .xls format: values, sizes and merged cells are carried over, looks are not.
  if (new Uint8Array(buffer, 0, 2)[0] !== 0x50) {
    try { buffer = window.XLSX.write(window.XLSX.read(buffer, { type: 'array', cellNF: true, cellStyles: true }), { type: 'array', bookType: 'xlsx' }); } catch (e) { throw Error(/password|encrypt/i.test(e.message) ? 'This file is password protected.' : 'This .xls file could not be read.'); }
    notes.push('colours, borders, pictures and page setup of the old .xls format (save as .xlsx to keep them)');
  }
  progress(5);
  const book = await readXlsx(buffer); progress(15);
  const noValue = book.sheets.reduce((a, s) => a + s.noValue, 0);
  if (noValue) notes.push(`${noValue} formula(s) with no saved result (open and save in Excel first)`);
  let missing = false;

  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden';
  const root = host.attachShadow({ mode: 'open' }), css = document.createElement('style'); css.textContent = '*{margin:0;padding:0;box-sizing:content-box}:host{all:initial}.x{font-kerning:normal;text-rendering:geometricPrecision}'; root.append(css); document.body.append(host);
  try {
    const faces = new Map();
    const getFace = async (font, arabic) => {
      const key = arabic ? (fontKey(font.name) === 'nastaliq' ? 'nastaliq' : 'naskh') : (k => /naskh|nastaliq/.test(k) ? 'sans' : k)(fontKey(font.name));
      const id = key + font.b + font.i; if (!faces.has(id)) faces.set(id, await face(key, font.b, font.i));
      return faces.get(id);
    };
    const widths = new Map();
    const advance = (f, str, size) => {
      const id = f.name + '\n' + str; let w = widths.get(id);
      if (w === undefined) { const b = engine.hb.createBuffer(); b.addText(str); b.guessSegmentProperties(); engine.hb.shape(f.font, b); const g = b.json(); b.destroy(); if (g.some(x => !x.g)) missing = true; w = g.reduce((a, x) => a + x.ax, 0) / f.upem; if (widths.size < 50000) widths.set(id, w); }
      return w * size;
    };
    const lineOf = (f, size) => size * (f.ascent + f.descent + f.gap);

    // Browser layout, for wrapping, mixed directions and mixed styles.
    async function flow(runs, width, wrap, align, rtl) {
      const div = document.createElement('div'); div.className = 'x'; div.dir = rtl ? 'rtl' : 'ltr';
      div.style.cssText = `width:${wrap ? Math.max(1, width) + 'pt' : 'max-content'};white-space:${wrap ? 'pre-wrap' : 'pre'};overflow-wrap:break-word;text-align:${align};line-height:normal`;
      for (const run of runs) for (const part of run.t.replace(/\r/g, '').split(/([\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]+(?:[ ]+[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]+)*)/)) {
        if (!part) continue;
        const f = await getFace(run.font, ARABIC.test(part)), span = document.createElement('span');
        span.textContent = part; span.w2p = f; advance(f, part.replace(/\s+/g, ' '), 1);
        span.style.cssText = `font-family:"w2p-${f.name}","w2p-NotoNaskhArabic-Regular";font-size:${run.font.size}pt;color:${run.font.color || '#000'}`;
        if (run.font.u) span.dataset.u = 1; if (run.font.s) span.dataset.s = 1; if (run.link) span.dataset.link = run.link;
        div.append(span);
      }
      root.append(div);
      const m = measure(div, div.getBoundingClientRect()), box = div.getBoundingClientRect(); div.remove();
      return { items: m.items, w: box.width * 0.75, h: box.height * 0.75 };
    }

    // Text of one cell or label inside a box; spill = how far it may run into empty neighbours.
    async function textIn(runs, box, o = {}) {
      const font = runs[0].font, str = runs.map(r => r.t).join(''), rtl = o.order === 2 || (o.order !== 1 && rtlText(str));
      let align = o.align || (rtl ? 'right' : 'left');
      const inner = Math.max(1, box.w - PAD * 2 - (o.indent || 0) * 7);
      const simple = runs.length === 1 && !o.wrap && !ARABIC.test(str) && !str.includes('\n');
      let scale = 1, out, w, h;
      if (simple) {
        const f = await getFace(font, false), width = advance(f, str, font.size);
        if (o.shrink && width > inner) scale = inner / width;
        const size = font.size * scale; w = width * scale; h = lineOf(f, size);
        out = [{ k: 'text', str, x: 0, y: f.gap * size / 2, w, h: size * (f.ascent + f.descent), f, size, color: font.color || '#000', link: runs[0].link }];
        const line = at => ({ k: 'line', x1: 0, x2: w, y: at, h: 0, w: Math.max(0.5, size / 16), c: font.color || '#000000' });
        if (font.u) out.push(line(size * (f.ascent + 0.12))); if (font.s) out.push(line(size * (f.ascent - 0.28)));
      } else {
        let laid = await flow(runs, inner, o.wrap, o.wrap ? align : rtl ? 'right' : 'left', rtl);
        if (o.shrink && !o.wrap && laid.w > inner) { scale = inner / laid.w; laid = await flow(runs.map(r => ({ ...r, font: { ...r.font, size: r.font.size * scale } })), inner, false, align, rtl); }
        out = laid.items; w = o.wrap ? inner : laid.w; h = laid.h; scale = 1;
      }
      const pad = PAD + (o.indent || 0) * 7;
      let x = align === 'right' ? box.x + box.w - w - (o.indent ? pad : PAD) : align === 'center' ? box.x + (box.w - w) / 2 : box.x + pad;
      const y = o.v === 'top' ? box.y + 0.5 : o.v === 'center' ? box.y + (box.h - h) / 2 : box.y + box.h - h - 0.5;
      // a little room above and below for tall letters and their marks
      const slack = font.size * 0.3, left = box.x - (o.spillLeft || 0), clip = [left, box.y - slack, box.w + (o.spillLeft || 0) + (o.spillRight || 0), box.h + slack * 2];
      const cut = x < left - 0.5 || x + w > left + clip[2] + 0.5 || h > box.h + slack * 2;
      return out.map(i => ({ ...i, x: i.x + x, x1: i.x1 + x, x2: i.x2 + x, y: i.y + y, ...(cut && { clip }) }));
    }

    const pages = [];
    for (const [si, sheet] of book.sheets.entries()) {
      check(); await tick();
      const key = (r, c) => r + ':' + c, xfOf = cell => book.xfs[cell?.xf || 0];
      const colInfo = c => sheet.cols.find(i => c >= i.min && c <= i.max);
      // What gets printed: the print areas, or everything with a value, a fill, a border or a drawing.
      let last = { r: 0, c: 0 };
      for (const cell of sheet.cells.values()) if (cell.value !== null && cell.value !== '') { last.r = Math.max(last.r, cell.r); last.c = Math.max(last.c, cell.c); }
      const valueRow = last.r, valueCol = last.c;
      for (const cell of sheet.cells.values()) { const s = xfOf(cell); if ((s.fill || Object.keys(s.border).length) && cell.r <= valueRow + 200 && cell.c <= valueCol + 50) { last.r = Math.max(last.r, cell.r); last.c = Math.max(last.c, cell.c); } }
      for (const m of sheet.merges) if (sheet.cells.get(key(m.r1, m.c1))?.value != null) { last.r = Math.max(last.r, m.r2); last.c = Math.max(last.c, m.c2); }
      for (const t of sheet.tables) { last.r = Math.max(last.r, t.area.r2); last.c = Math.max(last.c, t.area.c2); }
      const colWidth = c => { const i = colInfo(c); return i?.hidden ? 0 : i?.width ?? sheet.defaultWidth; };
      // Text that runs past the last column widens what is printed, as in Excel.
      for (const cell of sheet.cells.values()) {
        const s = xfOf(cell);
        if (typeof cell.value !== 'string' || !cell.value || s.wrap || s.shrink || s.rot || cell.c > valueCol || sheet.rtl || (s.h && s.h !== 'left' && s.h !== 'general') || rtlText(cell.value) || sheet.merges.some(m => m.r1 === cell.r && m.c1 === cell.c)) continue;
        let room = advance(await getFace(s.font, ARABIC.test(cell.value)), cell.value, s.font.size) + PAD * 2, c = cell.c;
        while ((room -= colWidth(c)) > 0 && c < cell.c + 100 && !(sheet.cells.get(key(cell.r, c + 1))?.value ?? '')) c++;
        last.c = Math.max(last.c, c);
      }
      for (const d of sheet.drawings) {
        let r = d.to?.r, c = d.to?.c;
        if (!d.to) { c = d.from?.c || 1; for (let w = d.x + d.w + (d.from?.dx || 0); w > colWidth(c) && c < 500; c++) w -= colWidth(c); r = (d.from?.r || 1) + Math.ceil((d.y + d.h) / sheet.defaultHeight) - 1; }
        last.r = Math.max(last.r, r); last.c = Math.max(last.c, c);
      }
      if (!last.r || !last.c) continue;
      const areas = sheet.areas.length ? sheet.areas.map(a => ({ r1: a.r1, c1: a.c1, r2: Math.min(a.r2, last.r), c2: Math.min(a.c2, last.c) })) : [{ r1: 1, c1: 1, r2: last.r, c2: last.c }];
      const maxR = Math.max(last.r, ...areas.map(a => a.r2)), maxC = Math.max(last.c, ...areas.map(a => a.c2));
      if (maxC > 1000 || maxR > 100000 || sheet.cells.size > 600000) throw Error(`Sheet "${sheet.name}" is too large to convert on this device.`);

      // Table styles and conditional formats, laid over the cell's own style.
      const inArea = (a, r, c) => r >= a.r1 && r <= a.r2 && c >= a.c1 && c <= a.c2;
      const numbers = areas_ => { const out = []; for (const cell of sheet.cells.values()) if (typeof cell.value === 'number' && areas_.some(a => inArea(a, cell.r, cell.c))) out.push(cell.value); return out; };
      for (const rule of sheet.rules) if (rule.type === 'colorScale') { const v = numbers(rule.areas); rule.min = v.reduce((a, b) => Math.min(a, b), Infinity); rule.max = v.reduce((a, b) => Math.max(a, b), -Infinity); }
      sheet.rules.sort((a, b) => b.priority - a.priority);
      const literal = a => /^".*"$/.test(a) ? a.slice(1, -1) : a !== '' && !isNaN(a) ? +a : (g => g ? sheet.cells.get(key(g.r1, g.c1))?.value : undefined)(range(a));
      const styleOf = (cell, r, c) => {
        const xf = cell ? xfOf(cell) : book.xfs[sheet.rows.get(r)?.xf || colInfo(c)?.xf || 0];
        let s = xf;
        for (const t of sheet.tables) if (inArea(t.area, r, c)) {
          const head = t.header && r === t.area.r1, band = t.stripes && (r - t.area.r1 - (t.header ? 1 : 0)) % 2 === 0;
          const line = { w: 0.5, dash: 'solid', c: t.line };
          s = { ...s, border: { bottom: line, ...(r === t.area.r1 && { top: line }), ...s.border }, fill: s.fill || (head ? t.headFill : band ? t.band : null), font: head ? { ...s.font, b: true, color: t.headFill ? '#FFFFFF' : s.font.color } : s.font };
        }
        const v = cell?.value;
        if (v !== null && v !== undefined && v !== '') for (const rule of sheet.rules) {
          if (!rule.areas.some(a => inArea(a, r, c))) continue;
          if (rule.type === 'colorScale') {
            if (typeof v !== 'number') continue;
            const p = (v - rule.min) / (rule.max - rule.min || 1), n = rule.colors.length - 1, k = Math.min(n - 1, Math.floor(p * n)), t = p * n - k;
            s = { ...s, fill: '#' + [1, 3, 5].map(i => Math.round(parseInt(rule.colors[k].substr(i, 2), 16) * (1 - t) + parseInt(rule.colors[k + 1].substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('') };
            continue;
          }
          const [a, b] = rule.args.map(literal);
          const hit = rule.type === 'containsText' ? String(v).toLowerCase().includes((rule.text || '').toLowerCase()) : { greaterThan: v > a, lessThan: v < a, equal: v == a, notEqual: v != a, greaterThanOrEqual: v >= a, lessThanOrEqual: v <= a, between: v >= a && v <= b, notBetween: v < a || v > b }[rule.op];
          if (hit && rule.style) s = { ...s, fill: rule.style.fill || s.fill, font: { ...s.font, color: rule.style.color || s.font.color, b: rule.style.b || s.font.b, i: rule.style.i || s.font.i } };
        }
        return s;
      };
      const shown = (cell, s) => {
        const v = cell.value;
        if (typeof v !== 'number') return { t: String(v) };
        let t; try { t = window.XLSX.SSF.format(s.fmt === 'General' ? 0 : s.fmt, v, { date1904: book.date1904 }); } catch { t = String(v); }
        const parts = typeof s.fmt === 'string' ? s.fmt.split(';') : [], part = parts[v < 0 && parts[1] !== undefined ? 1 : v === 0 && parts[2] !== undefined ? 2 : 0] || '';
        let colour = /\[(black|blue|cyan|green|magenta|red|white|yellow)\]/i.exec(part)?.[1].toLowerCase();
        if (!colour && typeof s.fmt === 'number' && v < 0 && [6, 8, 38, 40].includes(s.fmt)) colour = 'red';
        // Long whole numbers (IDs, phone numbers) keep every digit instead of 1.23E+11.
        if ((s.fmt === 0 || s.fmt === 'General') && Number.isSafeInteger(v)) t = String(v);
        return { t, general: s.fmt === 0 || s.fmt === 'General', color: colour && { black: '#000000', blue: '#0000FF', cyan: '#00FFFF', green: '#00FF00', magenta: '#FF00FF', red: '#FF0000', white: '#FFFFFF', yellow: '#FFFF00' }[colour] };
      };

      const merged = new Map(); for (const m of sheet.merges) for (let r = m.r1; r <= Math.min(m.r2, maxR); r++) for (let c = m.c1; c <= Math.min(m.c2, maxC); c++) merged.set(key(r, c), m);
      const X = [0, 0]; for (let c = 1; c <= maxC; c++) X[c + 1] = X[c] + colWidth(c);
      // Rows without a set height grow to fit wrapped or large text, as Excel does.
      const Y = [0, 0], byRow = new Map(); for (const cell of sheet.cells.values()) (byRow.get(cell.r) || byRow.set(cell.r, []).get(cell.r)).push(cell);
      for (let r = 1; r <= maxR; r++) {
        const info = sheet.rows.get(r); let h = info?.hidden ? 0 : info?.height ?? sheet.defaultHeight;
        // Arabic script is taller than the Latin line a stored height was measured for.
        if (!info?.hidden && !info?.custom) for (const cell of byRow.get(r) || []) {
          if (cell.value === null || cell.value === '' || cell.c > maxC || (merged.get(key(r, cell.c))?.r2 > r)) continue;
          const s = xfOf(cell), m = merged.get(key(r, cell.c)), w = (m ? X[Math.min(m.c2, maxC) + 1] - X[m.c1] : colWidth(cell.c)) - PAD * 2, str = String(cell.value);
          if (w <= 0 || (info?.height != null && !ARABIC.test(str))) continue;
          const arabic = ARABIC.test(str), f = await getFace(s.font, arabic);
          if (!s.wrap) h = Math.max(h, lineOf(f, s.font.size));
          else h = Math.max(h, str.includes('\n') || advance(f, str, s.font.size) > w ? (await flow([{ t: shown(cell, s).t, font: s.font }], w, true, 'left', rtlText(str))).h + 1 : lineOf(f, s.font.size));
        }
        Y[r + 1] = Y[r] + h;
        if (r % 500 === 0) { check(); await tick(); }
      }

      const P = sheet.page, availW = P.width - P.left - P.right, availH = P.height - P.top - P.bottom;
      const titles = (list, pos, from) => list && from > list[0] ? { a: list[0], b: Math.min(list[1], from - 1), size: pos[Math.min(list[1], from - 1) + 1] - pos[list[0]] } : null;
      // Cut one direction into pages.
      const split = (from, to, pos, room, breaks, title) => {
        const out = []; let a = from;
        while (a <= to) {
          const t = titles(title, pos, a), space = room - (t?.size || 0); let b = a;
          while (b < to && pos[b + 2] - pos[a] <= space + 0.05 && !breaks.includes(b)) b++;
          // never cut through a merged block if it can move whole to the next page
          if (b < to && !breaks.includes(b)) for (const m of sheet.merges) { const s = pos === Y ? m.r1 : m.c1, e = pos === Y ? m.r2 : m.c2; if (s > a && s <= b && e > b) b = s - 1; }
          if (pos[b + 1] > pos[a]) out.push({ a, b, t });
          a = b + 1;
        }
        return out;
      };
      const layout = scale => areas.map(a => ({ rows: split(a.r1, a.r2, Y, availH / scale, P.rowBreaks, sheet.titleRows), cols: split(a.c1, a.c2, X, availW / scale, P.colBreaks, sheet.titleCols) }));
      let scale = P.scale, parts;
      if (P.fit) {
        const biggest = (pos, k1, k2) => Math.max(...areas.map(a => pos[a[k2] + 1] - pos[a[k1]]));
        scale = Math.min(1, P.fitW ? availW * P.fitW / biggest(X, 'c1', 'c2') : 1, P.fitH ? availH * P.fitH / biggest(Y, 'r1', 'r2') : 1);
        for (let i = 0; i < 40; i++) { parts = layout(scale); if (parts.every(p => (!P.fitW || p.cols.length <= P.fitW) && (!P.fitH || p.rows.length <= P.fitH)) || scale <= 0.1) break; scale *= 0.97; }
      } else {
        // One column or row too big for the page would be cut, so shrink just enough.
        let big = 1; for (let c = 1; c <= maxC; c++) big = Math.min(big, availW / (colWidth(c) || 1) / scale); scale *= big; parts = layout(scale);
      }

      const lookup = ref => {
        const i = ref.lastIndexOf('!'), name = ref.slice(0, i).replace(/^'|'$/g, '').replace(/''/g, "'"), s = book.sheets.find(q => q.name === name), g = range(ref.slice(i + 1));
        if (!s || !g || (g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1) > 2000) return null;
        const out = []; for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) out.push(s.cells.get(key(r, c))?.value ?? '');
        return out;
      };
      const plain = (size, bold) => ({ name: 'Calibri', size, b: bold, color: '#404040' });
      const label = (str, x, y, w, size, align, bold) => textIn([{ t: str, font: plain(size, bold) }], { x, y, w, h: size * 1.4 }, { align, v: 'center', spillLeft: 30, spillRight: 30 });
      const widthOf = async (str, size) => advance(await getFace(plain(size), ARABIC.test(str)), str, size);
      // Floating pictures, charts and text boxes, once per sheet, in sheet coordinates.
      const floating = [];
      for (const d of sheet.drawings) {
        const edge = (pos, n, dflt) => pos[n] ?? pos[pos.length - 1] + (n - pos.length + 1) * dflt;
        const x = d.from ? edge(X, d.from.c, sheet.defaultWidth) + d.from.dx : d.x, y = d.from ? edge(Y, d.from.r, sheet.defaultHeight) + d.from.dy : d.y;
        const w = d.to ? edge(X, d.to.c, sheet.defaultWidth) + d.to.dx - x : d.w, h = d.to ? edge(Y, d.to.r, sheet.defaultHeight) + d.to.dy - y : d.h;
        if (w <= 0 || h <= 0) continue;
        let items;
        if (d.image) { const el = new Image(); el.src = URL.createObjectURL(d.image); try { await el.decode(); } catch { book.skipped.add('unreadable pictures'); continue; } items = [{ k: 'img', el, x, y, w, h }]; }
        else if (d.chart) { items = await drawChart(d.chart, x, y, w, h, lookup, book.themed, label, widthOf); if (!items) { book.skipped.add('some chart types'); items = await label('Chart type not supported', x, y + h / 2, w, 11, 'center'); } }
        else items = await textIn([{ t: d.box, font: plain(d.size) }], { x, y, w, h }, { wrap: true, v: 'top' });
        floating.push({ x, y, w, h, items });
      }

      // Items of one rectangle of cells, in sheet coordinates.
      async function band(rows, cols) {
        const out = [], done = new Set();
        for (let r = rows.a; r <= rows.b; r++) {
          if (Y[r + 1] === Y[r]) continue;
          for (let c = cols.a; c <= cols.b; c++) {
            if (X[c + 1] === X[c]) continue;
            const m = merged.get(key(r, c));
            if (m && done.has(m)) continue; if (m) done.add(m);
            const ar = m ? m.r1 : r, ac = m ? m.c1 : c, br = m ? Math.min(m.r2, maxR) : r, bc = m ? Math.min(m.c2, maxC) : c;
            const cell = sheet.cells.get(key(ar, ac)), s = styleOf(cell, ar, ac);
            const box = { x: X[ac], y: Y[ar], w: X[bc + 1] - X[ac], h: Y[br + 1] - Y[ar] };
            if (s.fill) out.push({ k: 'bg', ...box, c: s.fill });
            if (P.grid) out.push({ k: 'path', d: [Object.assign([box.x, box.y], { first: true }), [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h], [box.x, box.y]], stroke: '#C0C0C0', w: 0.25 });
            // the edges of a merged block come from the cells on its rim
            const end = m ? styleOf(sheet.cells.get(key(br, bc)), br, bc).border : s.border;
            for (const [side, b] of [['left', s.border.left], ['top', s.border.top], ['right', end.right], ['bottom', end.bottom]]) {
              if (!b) continue;
              const flat = side === 'top' || side === 'bottom', px = side === 'right' ? box.x + box.w : box.x, py = side === 'bottom' ? box.y + box.h : box.y;
              for (const off of b.double ? [-1, 1] : [0]) out.push({ k: 'line', x1: px + (flat ? 0 : off), x2: flat ? px + box.w : px + off, y: py + (flat ? off : 0), h: flat ? 0 : box.h, w: b.w, c: b.c, dash: b.dash });
            }
            if (!cell || cell.value === null || cell.value === '') continue;
            const value = shown(cell, s), isNumber = typeof cell.value === 'number', str = value.t;
            if (!str) continue;
            let align = { left: 'left', right: 'right', center: 'center', centerContinuous: 'center', justify: '', distributed: 'center' }[s.h] ?? '';
            if (!align) align = isNumber ? 'right' : cell.type === 'b' || cell.type === 'e' ? 'center' : rtlText(str) || s.order === 2 ? 'right' : 'left';
            // "left" and "right" are mirrored with the sheet
            else if (sheet.rtl && align !== 'center') align = align === 'left' ? 'right' : 'left';
            let font = value.color ? { ...s.font, color: value.color } : s.font;
            let text = str, shrink = s.shrink;
            if (isNumber && !s.wrap) {
              const f = await getFace(font, false), room = box.w - PAD * 2;
              // A number is never cut or turned into ####: drop General decimals, then shrink.
              if (advance(f, text, font.size) > room) {
                if (value.general) for (let d = 9; d >= 0 && advance(f, text, font.size) > room; d--) { const t = String(+cell.value.toFixed(d)); if (+t || !cell.value) text = t; }
                shrink = true;
              }
            }
            const o = { align, v: s.v, wrap: s.wrap && !s.rot, shrink, indent: s.indent, order: s.order };
            // Text runs on into empty neighbours.
            if (!isNumber && !o.wrap && !m && !shrink && !s.rot) {
              const empty = k => !merged.has(key(r, k)) && !(sheet.cells.get(key(r, k))?.value ?? '');
              const goRight = align === 'left' ? !sheet.rtl : align === 'right' ? sheet.rtl : true, goLeft = align === 'center' || !goRight;
              // on a mirrored sheet "right" on paper is a lower column number
              let after = 0, before = 0;
              if (goRight || align === 'center') for (let k = c + 1; k <= cols.b && empty(k) && after < 1000; k++) after += X[k + 1] - X[k];
              if (goLeft) for (let k = c - 1; k >= cols.a && empty(k) && before < 1000; k--) before += X[k + 1] - X[k];
              o.spillRight = sheet.rtl ? before : after; o.spillLeft = sheet.rtl ? after : before;
            }
            const runs = (cell.rich && !isNumber ? cell.rich.map(x => ({ t: x.t, font: x.font || font })) : [{ t: text, font }]).map(x => ({ ...x, link: cell.link }));
            const flip = sheet.rtl ? { ...box, x: -box.x - box.w } : box;
            let items;
            if (s.rot && s.rot <= 180) {
              const a = s.rot > 90 ? 90 - s.rot : s.rot, cx = flip.x + flip.w / 2, cy = flip.y + flip.h / 2, up = Math.abs(a) > 45;
              // after turning, the cell's bottom is the start of the line and its left is the top
              const pick = (v, start, end) => v === 'center' ? 'center' : v === end ? 'end' : start;
              const along = pick(s.v || 'bottom', a > 0 ? 'bottom' : 'top', a > 0 ? 'top' : 'bottom'), across = pick(s.h || 'left', a > 0 ? 'left' : 'right', a > 0 ? 'right' : 'left');
              items = await textIn(runs, up ? { x: cx - flip.h / 2, y: cy - flip.w / 2, w: flip.h, h: flip.w } : flip, { align: along === 'end' ? 'right' : along === 'center' ? 'center' : 'left', v: across === 'end' ? 'bottom' : across === 'center' ? 'center' : 'top', spillLeft: 500, spillRight: 500 });
              items = items.map(i => ({ ...i, rot: { a, x: cx, y: cy }, clip: [flip.x, flip.y, flip.w, flip.h] }));
            } else items = await textIn(s.rot === 255 ? [{ t: [...text].join('\n'), font }] : runs, flip, s.rot === 255 ? { align: 'center', wrap: true, v: s.v } : o);
            // text was laid out in paper direction already; mark it so it is not mirrored again
            out.push(...items.map(i => ({ ...i, laid: true })));
          }
        }
        return out;
      }

      const list = [];
      for (const part of parts) {
        const outer = P.overFirst ? part.rows : part.cols, innerList = P.overFirst ? part.cols : part.rows;
        for (const a of outer) for (const b of innerList) list.push(P.overFirst ? [a, b] : [b, a]);
      }
      for (const [k, [rows, cols]] of list.entries()) {
        if (k % 5 === 0) { check(); progress(15 + Math.round((si + k / list.length) / book.sheets.length * 55)); await tick(); }
        const tw = (cols.t?.size || 0) + X[cols.b + 1] - X[cols.a], th = (rows.t?.size || 0) + Y[rows.b + 1] - Y[rows.a];
        const ox = P.centerX ? P.left + (availW - tw * scale) / 2 : sheet.rtl ? P.width - P.right - tw * scale : P.left;
        const oy = P.centerY ? P.top + (availH - th * scale) / 2 : P.top;
        const page = { s: P, items: [], sheet };
        // One piece = a block of rows by a block of columns, including repeated titles.
        const rowBlocks = [...(rows.t ? [[rows.t, 0]] : []), [rows, rows.t?.size || 0]], colBlocks = [...(cols.t ? [[cols.t, 0]] : []), [cols, cols.t?.size || 0]];
        for (const [rb, dy] of rowBlocks) for (const [cb, dx] of colBlocks) {
          const x0 = X[cb.a], y0 = Y[rb.a], bw = X[cb.b + 1] - x0, bh = Y[rb.b + 1] - y0;
          const left = ox + (sheet.rtl ? tw - dx - bw : dx) * scale, topY = oy + dy * scale;
          const edge = 1.5, clip = [left - edge, topY - edge, bw * scale + edge * 2, bh * scale + edge * 2];
          const origin = sheet.rtl ? -x0 - bw : x0;
          const add = (i, mirrored, extra) => {
            const mx = v => left + (v - origin) * scale, my = v => topY + (v - y0) * scale;
            let n = i;
            if (mirrored && sheet.rtl) n = i.k === 'line' ? { ...i, x1: -i.x1, x2: -i.x2 } : i.k === 'path' ? { ...i, d: i.d.map(q => Object.assign(q.map((v, j) => j % 2 ? v : -v), { first: q.first })) } : { ...i, x: -i.x - i.w };
            const c = n.clip && [mx(n.clip[0]), my(n.clip[1]), n.clip[2] * scale, n.clip[3] * scale];
            page.items.push({ ...n, ...extra, x: mx(n.x), y: my(n.y), x1: mx(n.x1), x2: mx(n.x2), w: n.k === 'line' || n.k === 'path' ? n.w * scale : n.w * scale, h: n.h * scale, size: n.size * scale,
              ...(n.d && { d: n.d.map(q => Object.assign(q.map((v, j) => j % 2 ? my(v) : mx(v)), { first: q.first })) }), ...(n.rot && { rot: { a: n.rot.a, x: mx(n.rot.x), y: my(n.rot.y) } }), ...((c || extra) && { clip: extra?.clip && !c ? clip : c ? inside(c, clip) : clip }) });
          };
          for (const i of await band(rb, cb)) add(i, !i.laid);
          // Drawings keep their own left-to-right shape, moved to the mirrored place.
          for (const f of floating) {
            if (f.x >= x0 + bw || f.x + f.w <= x0 || f.y >= y0 + bh || f.y + f.h <= y0) continue;
            const shift = sheet.rtl ? -f.x * 2 - f.w : 0;
            for (const i of f.items) add({ ...i, x: i.x + shift, x1: i.x1 + shift, x2: i.x2 + shift, ...(i.d && { d: i.d.map(q => Object.assign(q.map((v, j) => j % 2 ? v : v + shift), { first: q.first })) }), ...(i.clip && { clip: [i.clip[0] + shift, ...i.clip.slice(1)] }) }, false, { top: true, clip });
          }
        }
        pages.push(page);
        if (pages.length > 3000) throw Error('This workbook would make more than 3000 pages. Set a print area or "Fit to page" in Excel.');
      }
    }
    if (!pages.length) throw Error('There is nothing to print: the workbook is empty.');
    check(); progress(72);
    await headers(pages, textIn);
    const bytes = await write(pages, check, progress);
    if (missing) notes.push('some characters the converter has no font for (for example Chinese or emoji)');
    const skipped = [...book.skipped, ...notes];
    return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: file.name.replace(/\.xlsx?$/i, '') + '.pdf', skipped, pages: pages.length };
  } finally { host.remove(); }
}

const inside = (a, b) => { const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]); return [x, y, Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - x), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - y)]; };

// Page headers and footers: &L &C &R sections with page, date, sheet and file codes.
async function headers(pages, textIn) {
  const now = new Date();
  for (const [index, page] of pages.entries()) {
    const P = page.s, kind = P.differentFirst && pages.findIndex(p => p.sheet === page.sheet) === index ? 'first' : P.differentEven && (index + 1) % 2 === 0 ? 'even' : 'odd';
    for (const where of ['Header', 'Footer']) {
      const code = P.hf[kind + where]; if (!code) continue;
      const parts = { L: '', C: '', R: '' }; let side = 'C', size = 11, bold = false;
      for (const m of code.matchAll(/&&|&"[^"]*"|&K.{6}|&\d+|&[A-Za-z]|[^&]+/g)) {
        const t = m[0];
        if (t === '&&') parts[side] += '&';
        else if (/^&\d+$/.test(t)) size = +t.slice(1);
        else if (t[0] !== '&') parts[side] += t;
        else if ('LCR'.includes(t[1])) side = t[1];
        else if (t[1] === 'B') bold = !bold;
        else parts[side] += { P: index + 1, N: pages.length, D: now.toLocaleDateString('en-GB'), T: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), A: page.sheet.name, F: '' }[t[1]] ?? '';
      }
      for (const [k, str] of Object.entries(parts)) {
        if (!str) continue;
        const lines = str.split('\n').length, h = size * 1.35 * lines, y = where === 'Header' ? P.headerAt : P.height - P.footerAt - h;
        page.items.push(...await textIn([{ t: str, font: { name: 'Calibri', size, b: bold } }], { x: P.left, y, w: P.width - P.left - P.right, h }, { align: { L: 'left', C: 'center', R: 'right' }[k], v: 'top', wrap: str.includes('\n') }));
      }
    }
  }
}
