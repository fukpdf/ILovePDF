// Ruled tables and text colours, both read from the page's drawing commands.
const mult = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

// Walks the operator list, keeping the transform, the fill colour and the text position.
function walk(list, OPS, view, visit) {
  let m = view, fill = '#000000', tm = [1, 0, 0, 1, 0, 0], line = [0, 0], size = 1, lead = 0, spacing = 0, word = 0, hs = 1; const stack = [];
  const move = (x, y) => { line = [x, y]; tm = mult(tm.line || tm, [1, 0, 0, 1, x, y]); };
  let lm = tm;
  const next = (x, y) => { lm = mult(lm, [1, 0, 0, 1, x, y]); tm = lm; };
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i], a = list.argsArray[i];
    if (fn === OPS.save) stack.push([m, fill]); else if (fn === OPS.restore) [m, fill] = stack.pop() || [m, fill];
    else if (fn === OPS.transform) m = mult(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push([m, fill]); if (a?.[0]) m = mult(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) [m, fill] = stack.pop() || [m, fill];
    else if (fn === OPS.setFillRGBColor) fill = typeof a[0] === 'string' ? a[0] : '#' + [0, 1, 2].map(k => Math.round(a[k]).toString(16).padStart(2, '0')).join('');
    else if (fn === OPS.beginText) lm = tm = [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.setFont) size = a[1];
    else if (fn === OPS.setLeading) lead = -a[0];
    else if (fn === OPS.setCharSpacing) spacing = a[0];
    else if (fn === OPS.setWordSpacing) word = a[0];
    else if (fn === OPS.setHScale) hs = a[0] / 100;
    else if (fn === OPS.setTextMatrix) lm = tm = (a.length === 6 ? [...a] : [...a[0]]);
    else if (fn === OPS.moveText) next(a[0], a[1]);
    else if (fn === OPS.setLeadingMoveText) { lead = a[1]; next(a[0], a[1]); }
    else if (fn === OPS.nextLine) next(0, lead);
    else if (fn === OPS.showText) {
      const at = mult(m, tm);
      let w = 0; for (const g of a[0]) w += typeof g === 'number' ? -g * size / 1000 : ((g?.width || 0) * size / 1000 + spacing + (g?.isSpace ? word : 0));
      visit.text?.(at[4], at[5], fill, a[0]);
      tm = mult(tm, [1, 0, 0, 1, w * hs, 0]);
    } else if (fn === OPS.constructPath) visit.path?.(a, m, list.fnArray[i + 1], fill);
  }
}

// Start point, colour and characters of every piece of text, when the page uses colour at all.
export function colours(list, OPS, view) {
  const out = [];
  walk(list, OPS, view, { text: (x, y, c, glyphs) => out.push({ x, y, c, s: glyphs.map(g => (typeof g === 'number' ? '' : g?.unicode || '')).join('').replace(/\s+/g, ' ').trim() }) });
  return out.some(t => t.c !== '#000000') ? out : [];
}
// pdf.js joins differently coloured words into one item, so items are cut where the colour changes.
export function paint(items, shown) {
  if (!shown.length) return items;
  const rows = new Map(), out = [];
  for (const s of shown) { const k = Math.round(s.y); (rows.get(k) || rows.set(k, []).get(k)).push(s); }
  for (const p of items) {
    const here = [-1, 0, 1].flatMap(d => rows.get(Math.round(p.y) + d) || []).filter(s => s.s && s.x >= p.x - p.size * 0.5 && s.x < p.x + p.w).sort((a, b) => a.x - b.x);
    // Cutting by character position is only safe for left-to-right Latin, Greek and Cyrillic; other scripts stay whole.
    if (/[^\u0000-\u052F\u2000-\u20CF]/.test(p.str)) {
      const used = new Set(here.map(s => s.c)), c = used.size === 1 ? [...used][0] : '';
      out.push(c && c !== '#000000' && !/^#(f[0-9a-f]){3}$/i.test(c) ? { ...p, c: c.slice(1).toUpperCase() } : p); continue;
    }
    const marks = new Array(p.str.length).fill(''); let from = 0, any = false;
    for (const s of here) {
      const at = p.str.indexOf(s.s, from); if (at < 0) continue;
      from = at + s.s.length;
      // White text sits on a dark shape that Word will not have, so it stays black.
      if (s.c !== '#000000' && !/^#(f[0-9a-f]){3}$/i.test(s.c)) { marks.fill(s.c.slice(1).toUpperCase(), at, from); any = true; }
    }
    if (!any) { out.push(p); continue; }
    for (let i = 0, j = 1; j <= p.str.length; j++) {
      if (j < p.str.length && marks[j] === marks[i]) continue;
      out.push({ ...p, str: p.str.slice(i, j), x: p.x + p.w * i / p.str.length, w: p.w * (j - i) / p.str.length, c: marks[i] || undefined }); i = j;
    }
  }
  return out;
}

// Straight lines and filled boxes of a page.
export function strokes(list, OPS, view) {
  const lines = [], boxes = [], skip = new Set([OPS.endPath, OPS.clip, OPS.eoClip]), filled = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke]);
  const add = (x0, y0, x1, y1) => {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    if (h <= 2 && w > 12) lines.push({ h: true, at: (y0 + y1) / 2, from: Math.min(x0, x1), to: Math.max(x0, x1) });
    else if (w <= 2 && h > 8) lines.push({ h: false, at: (x0 + x1) / 2, from: Math.min(y0, y1), to: Math.max(y0, y1) });
  };
  walk(list, OPS, view, {
    path([ops, args], m, after, colour) {
      if (skip.has(after) || lines.length > 3000) return;
      const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      let k = 0, start = null, pen = null;
      for (const op of ops) {
        if (op === OPS.moveTo) { start = pen = at(args[k++], args[k++]); }
        else if (op === OPS.lineTo) { const q = at(args[k++], args[k++]); if (pen) add(...pen, ...q); pen = q; }
        else if (op === OPS.rectangle) {
          const x = args[k++], y = args[k++], w = args[k++], h = args[k++], p = at(x, y), q = at(x + w, y + h);
          if (filled.has(after) && boxes.length < 3000 && !/^#(f[0-9a-f]){3}$/i.test(colour) && Math.abs(q[0] - p[0]) > 8 && Math.abs(q[1] - p[1]) > 8) boxes.push({ x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), y0: Math.min(p[1], q[1]), y1: Math.max(p[1], q[1]), c: colour.slice(1).toUpperCase() });
          if (Math.abs(q[0] - p[0]) <= 2 || Math.abs(q[1] - p[1]) <= 2) add(...p, ...q); // a thin bar is a line
          else if (after !== OPS.fill && after !== OPS.eoFill) { add(p[0], p[1], q[0], p[1]); add(p[0], q[1], q[0], q[1]); add(p[0], p[1], p[0], q[1]); add(q[0], p[1], q[0], q[1]); }
        } else if (op === OPS.closePath) { if (pen && start) add(...pen, ...start); pen = start; }
        else if (op === OPS.curveTo) { pen = at(args[k + 4], args[k + 5]); k += 6; }
        else { pen = at(args[k + 2], args[k + 3]); k += 4; }
      }
    },
  });
  return { lines, boxes };
}

// Underlines and strike-throughs are drawn as lines near the baseline of the words they belong to.
export function decorate(items, lines) {
  const flat = lines.filter(l => l.h); if (!flat.length) return items;
  const out = [];
  for (const p of items) {
    let parts = [p];
    for (const [key, lo, hi] of [['ul', 0.02, 0.3], ['st', -0.45, -0.15]]) {
      const row = items.filter(q => Math.abs(q.y - p.y) < 1), left = Math.min(...row.map(q => q.x)), right = Math.max(...row.map(q => q.x + q.w));
      // A line reaching well past the text is a separator or a table border, not a decoration.
      const marks = flat.filter(l => l.at - p.y >= p.size * lo && l.at - p.y <= p.size * hi && l.from >= left - 3 && l.to <= right + 3 && Math.min(l.to, p.x + p.w) - Math.max(l.from, p.x) > 4);
      if (!marks.length) continue;
      parts = parts.flatMap(q => {
        const pieces = []; let at = 0;
        for (const word of q.str.split(/(\s+)/)) {
          if (!word) continue;
          const x = q.x + q.w * at / q.str.length, w = q.w * word.length / q.str.length, on = marks.some(l => x + w / 2 > l.from && x + w / 2 < l.to);
          const last = pieces[pieces.length - 1]; at += word.length;
          if (last && !!last[key] === on) { last.str += word; last.w += w; } else pieces.push({ ...q, str: word, x, w, [key]: on });
        }
        return pieces;
      });
    }
    out.push(...parts);
  }
  return out;
}

// Ruled tables: horizontal and vertical lines that touch form a grid.
export function grids({ lines, boxes }) {
  // Group lines that cross or touch.
  const parent = lines.map((_, i) => i), root = i => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const H = lines.map((l, i) => [l, i]).filter(x => x[0].h), V = lines.map((l, i) => [l, i]).filter(x => !x[0].h);
  for (const [h, i] of H) for (const [v, j] of V) if (v.at >= h.from - 3 && v.at <= h.to + 3 && h.at >= v.from - 3 && h.at <= v.to + 3) parent[root(i)] = root(j);
  const groups = new Map(); lines.forEach((l, i) => { const r = root(i); (groups.get(r) || groups.set(r, []).get(r)).push(l); });
  const marks = values => values.sort((a, b) => a - b).reduce((out, v) => { if (!out.length || v - out[out.length - 1] > 4) out.push(v); return out; }, []);
  const out = [];
  for (const g of groups.values()) {
    const xs = marks(g.filter(l => !l.h).map(l => l.at)), ys = marks(g.filter(l => l.h).map(l => l.at));
    // At least two columns and two rows: a single box is a frame, not a table.
    if (xs.length < 3 || ys.length < 3 || xs.length > 40 || (xs.length - 1) * (ys.length - 1) > 2000) continue;
    const drawn = (h, at, mid) => g.some(l => l.h === h && Math.abs(l.at - at) <= 4 && l.from <= mid && l.to >= mid);
    out.push({ xs, ys, drawn, boxes, x: xs[0], y: ys[0], w: xs[xs.length - 1] - xs[0], h: ys[ys.length - 1] - ys[0] });
  }
  return out;
}

// Puts the page's text into the grid's cells, merging cells that have no line between them.
export function fill(grid, items) {
  const { xs, ys, drawn } = grid, cols = xs.length - 1, rows = ys.length - 1, taken = new Set(), cells = [];
  const inside = p => { const x = p.x + Math.min(p.w / 2, 4), y = p.y - p.size * 0.3; return x > grid.x - 2 && x < grid.x + grid.w + 2 && y > grid.y - 2 && y < grid.y + grid.h + 2; };
  const mine = items.filter(inside);
  if (mine.length < 3) return null;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (taken.has(r * cols + c)) continue;
    let cs = 1, rs = 1;
    while (c + cs < cols && !drawn(false, xs[c + cs], (ys[r] + ys[r + 1]) / 2)) cs++;
    while (r + rs < rows && !drawn(true, ys[r + rs], (xs[c] + xs[c + cs]) / 2)) rs++;
    for (let i = r; i < r + rs; i++) for (let j = c; j < c + cs; j++) taken.add(i * cols + j);
    const shade = grid.boxes.find(b => b.x0 <= xs[c] + 6 && b.x1 >= xs[c + cs] - 6 && b.y0 <= ys[r] + 5 && b.y1 >= ys[r + rs] - 5);
    cells.push({ r, c, rs, cs, x0: xs[c], x1: xs[c + cs], y0: ys[r], y1: ys[r + rs], items: [], shade: shade?.c });
  }
  for (const p of mine) {
    const x = p.x + Math.min(p.w / 2, 4), y = p.y - p.size * 0.3;
    const cell = cells.find(q => x >= q.x0 - 2 && x < q.x1 && y >= q.y0 - 2 && y < q.y1) || cells[cells.length - 1];
    cell.items.push(p);
  }
  // Mostly empty boxes are a form or a diagram rather than a data table.
  if (cells.filter(q => q.items.length).length < Math.max(3, cells.length * 0.3)) return null;
  return { cells, cols, rows, used: new Set(mine) };
}
