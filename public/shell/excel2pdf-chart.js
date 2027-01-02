// Charts drawn as vectors: column, bar, line, area, scatter, pie and doughnut.
import { kids, kid, all, tint } from './excel2pdf-read.js';

const K = 0.5523;
const poly = (pts, fill, stroke, w, close) => { const d = (close ? [...pts, pts[0]] : pts).map(p => [...p]); d[0].first = true; return { k: 'path', d, fill, stroke, w }; };
const box = (x, y, w, h, fill) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, null, 0, true);
// A ring or pie slice, as short curves.
function slice(cx, cy, r, inner, from, to, fill) {
  const d = [], arc = (rad, a, b) => {
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / (Math.PI / 2))), step = (b - a) / n, h = 4 / 3 * Math.tan(step / 4);
    for (let i = 0; i < n; i++) { const p = a + i * step, q = p + step, x = v => cx + rad * Math.cos(v), y = v => cy + rad * Math.sin(v); d.push([x(p) - h * rad * Math.sin(p), y(p) + h * rad * Math.cos(p), x(q) + h * rad * Math.sin(q), y(q) - h * rad * Math.cos(q), x(q), y(q)]); }
  };
  const start = [cx + r * Math.cos(from), cy + r * Math.sin(from)]; start.first = true; d.push(start); arc(r, from, to);
  if (inner) { d.push([cx + inner * Math.cos(to), cy + inner * Math.sin(to)]); arc(inner, to, from); } else d.push([cx, cy]);
  d.push([start[0], start[1]]);
  return { k: 'path', d, fill, stroke: '#FFFFFF', w: 0.75 };
}
const nice = v => { const e = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].find(m => m * e >= v) * e; };

// Returns items for one chart inside (x, y, w, h), or null when the chart type is not supported.
export async function drawChart(xml, x, y, w, h, lookup, themed, text, widthOf, zoom = 1) {
  const chart = kid(xml, 'chart'), plot = kid(chart, 'plotArea');
  const groups = kids(plot).filter(e => /Chart$/.test(e.localName));
  if (!groups.length || groups.some(g => !/^(bar|bar3D|line|line3D|area|area3D|pie|pie3D|doughnut|scatter|radar)Chart$/.test(g.localName))) return null;
  const val = (e, n) => kid(e, n)?.getAttribute('val');
  const points = node => {
    if (!node) return [];
    const ref = all(node, 'f')[0]?.textContent, live = ref && lookup(ref);
    if (live) return live;
    const out = []; for (const p of all(node, 'pt')) out[+p.getAttribute('idx')] = kid(p, 'v')?.textContent;
    const count = +all(node, 'ptCount')[0]?.getAttribute('val') || out.length;
    return Array.from({ length: count }, (_, i) => out[i] ?? kid(node, 'v')?.textContent ?? '');
  };
  const colourOf = (e, i) => {
    const fill = kid(e, 'spPr', 'solidFill') || kid(e, 'spPr', 'ln', 'solidFill'), c = fill?.firstElementChild, v = c?.getAttribute('val');
    if (c?.localName === 'srgbClr') return '#' + v;
    const k = v && /accent(\d)/.exec(v); const base = themed[3 + (k ? +k[1] : i % 6 + 1)];
    return '#' + tint(base, !k && i >= 6 ? 0.4 : 0);
  };
  let n = 0;
  const rightAxes = new Set(kids(plot, 'valAx').filter(a => val(a, 'axPos') === 'r').map(a => val(a, 'axId')));
  const titleOf = node => node ? all(kid(node, 'title'), 't').map(t => t.textContent).join('') : '';
  const series = groups.flatMap(g => kids(g, 'ser').map(s => ({
    type: g.localName.replace(/(3D)?Chart$/, ''), dir: val(g, 'barDir'), grouping: val(g, 'grouping'), hole: val(g, 'holeSize'), s, color: colourOf(s, n++), labels: kid(s, 'dLbls') || kid(g, 'dLbls'), second: groups.length > 1 && kids(g, 'axId').some(a => rightAxes.has(a.getAttribute('val'))),
    name: points(kid(s, 'tx'))[0] || `Series ${n}`, cats: points(kid(s, 'cat') || kid(s, 'xVal')), values: points(kid(s, 'val') || kid(s, 'yVal')).map(v => v === '' || v == null || isNaN(+v) ? null : +v)
  })));
  // a chart with its own fill (or none) is not painted white
  const own = kids(kid(xml, 'spPr')).some(e => /^(noFill|solidFill|gradFill|blipFill|pattFill)$/.test(e.localName));
  // (zoom is above 1 on slides only, where a chart without a fill has no frame either)
  const items = own || zoom > 1 ? [] : [box(x, y, w, h, '#FFFFFF'), poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], null, '#BFBFBF', 0.75, true)];
  const label = async (str, cx, cy, width, align = 'center', base = 9, bold) => { const size = base * zoom, wide = width * zoom; items.push(...await text(String(str), cx - (align === 'center' ? wide / 2 : align === 'right' ? wide : 0), cy - size * 0.7, wide, size, align, bold)); };
  const measureText = async str => await widthOf(str, 9 * zoom);
  let top = y + 8, bottom = y + h - 8;
  const titleNode = kid(chart, 'title');
  // a chart of one series is titled with its name even without a title element
  if (val(chart, 'autoTitleDeleted') !== '1' && (titleNode || series.length === 1)) {
    const title = (titleNode ? all(titleNode, 't') : []).map(t => t.textContent).join('') || points(kid(titleNode, 'tx'))[0] || (series.length === 1 ? series[0].name : '');
    if (title) { await label(title, x + w / 2, top + 8 * zoom, (w - 16) / zoom, 'center', 13, true); top += 22 * zoom; }
  }
  if (!series.length) return items;
  const round = series[0].type === 'pie' || series[0].type === 'doughnut', cats = series.reduce((a, s) => s.cats.length > a.length ? s.cats : a, []);
  const count = Math.max(1, ...series.map(s => s.values.length));
  if (kid(chart, 'legend')) {
    const list = round ? Array.from({ length: count }, (_, i) => [cats[i] ?? i + 1, colourOf(kids(series[0].s, 'dPt').find(d => val(d, 'idx') == i), i)]) : series.map(s => [s.name, s.color]);
    const widths = await Promise.all(list.map(async ([t]) => await measureText(String(t)) + 22 * zoom)), total = widths.reduce((a, b) => a + b, 0), rows = Math.min(4, Math.ceil(total / (w - 16)));
    bottom -= rows * 12 * zoom;
    let lx = x + Math.max(8, (w - total) / 2), ly = bottom + 8 * zoom;
    for (const [i, [t, c]] of list.entries()) {
      if (lx + widths[i] > x + w - 4 && lx > x + 8) { lx = x + 8; ly += 12 * zoom; }
      if (ly > y + h - 4) break;
      items.push(box(lx, ly - 3, 7, 7, c)); await label(t, lx + 10, ly, (widths[i] - 12) / zoom, 'left'); lx += widths[i];
    }
  }
  if (round) {
    const s = series[0], sum = s.values.reduce((a, v) => a + Math.abs(v || 0), 0) || 1, cx = x + w / 2, cy = (top + bottom) / 2, r = Math.max(5, Math.min(w - 20, bottom - top - 6) / 2);
    let a = -Math.PI / 2;
    for (const [i, v] of s.values.entries()) { if (!v) continue; const b = a + Math.abs(v) / sum * Math.PI * 2; items.push(slice(cx, cy, r, s.type === 'doughnut' ? r * (+s.hole || 50) / 100 : 0, a, b, colourOf(kids(s.s, 'dPt').find(d => val(d, 'idx') == i), i))); a = b; }
    // values or percentages on the slices
    const tags = s.labels;
    if (tags && (val(tags, 'showVal') === '1' || val(tags, 'showPercent') === '1')) {
      let from = -Math.PI / 2;
      for (const v of s.values) { if (!v) continue; const span = Math.abs(v) / sum * Math.PI * 2, mid = from + span / 2; from += span; await label(val(tags, 'showPercent') === '1' ? Math.round(Math.abs(v) / sum * 100) + '%' : +v.toFixed(2), cx + r * 0.72 * Math.cos(mid), cy + r * 0.72 * Math.sin(mid), 40); }
    }
    return items;
  }
  if (series[0].type === 'radar') {
    const cx = x + w / 2, cy = (top + bottom) / 2, r = Math.max(10, Math.min(w - 60, bottom - top - 30) / 2), high = nice(Math.max(1, ...series.flatMap(s => s.values.map(q => q || 0))));
    const point = (i, q) => { const a = -Math.PI / 2 + i * Math.PI * 2 / count; return [cx + r * q / high * Math.cos(a), cy + r * q / high * Math.sin(a)]; };
    for (let k = 1; k <= 4; k++) items.push(poly(Array.from({ length: count }, (_, i) => point(i, high * k / 4)), null, '#D9D9D9', 0.5, true));
    for (let i = 0; i < count; i++) { items.push(poly([[cx, cy], point(i, high)], null, '#D9D9D9', 0.5)); const p = point(i, high * 1.14); await label(cats[i] ?? i + 1, p[0], p[1], 60); }
    for (const s of series) items.push(poly(Array.from({ length: count }, (_, i) => point(i, s.values[i] || 0)), null, s.color, 2, true));
    return items;
  }
  const flat = series[0].type === 'bar' && series[0].dir === 'bar', scatter = series[0].type === 'scatter';
  const stacked = /stacked/i.test(series[0].grouping || ''), percent = series[0].grouping === 'percentStacked';
  const totals = Array.from({ length: count }, (_, i) => series.reduce((a, s) => a + Math.abs(s.values[i] || 0), 0) || 1);
  const v = (s, i) => s.values[i] === null ? null : percent ? s.values[i] / totals[i] * 100 : s.values[i];
  let low = 0, high = 0;
  for (let i = 0; i < count; i++) { let up = 0, down = 0; for (const s of series.filter(q => !q.second)) { const q = v(s, i) || 0; if (stacked) q > 0 ? up += q : down += q; else { up = Math.max(up, q); down = Math.min(down, q); } } high = Math.max(high, up); low = Math.min(low, down); }
  const step = nice((high - low || 1) * 1.05 / 7); high = Math.ceil(high / step - 1e-9) * step || step; low = Math.floor(low / step + 1e-9) * step;
  const ticks = []; for (let t = low; t <= high + step / 2; t += step) ticks.push(+t.toPrecision(12));
  // A second value axis on the right has its own range.
  const other = series.filter(s => s.second), top2 = Math.max(0, ...other.flatMap(s => s.values.map(q => q || 0))), low2 = Math.min(0, ...other.flatMap(s => s.values.map(q => q || 0))), step2 = nice((top2 - low2 || 1) / 5);
  const high2 = Math.ceil(top2 / step2 - 1e-9) * step2 || step2, base2 = Math.floor(low2 / step2 + 1e-9) * step2;
  const catTitle = titleOf(kid(plot, 'catAx')), valAxes = kids(plot, 'valAx'), valTitle = titleOf(valAxes.find(a => val(a, 'axPos') !== 'r' && (!scatter || val(a, 'axPos') === 'l'))), rightTitle = titleOf(valAxes.find(a => val(a, 'axPos') === 'r'));
  const xTitle = scatter ? titleOf(valAxes.find(a => val(a, 'axPos') === 'b')) : catTitle, upTitle = flat ? xTitle : valTitle, downTitle = flat ? valTitle : xTitle;
  const names = Array.from({ length: count }, (_, i) => String(cats[i] ?? i + 1));
  const side = flat ? Math.min(w * 0.3, Math.max(...await Promise.all(names.map(t => measureText(t)))) + 8) : Math.max(...await Promise.all(ticks.map(t => measureText(String(t))))) + 8;
  const L = x + 8 + side + (upTitle ? 14 : 0), R = x + w - 12 - (other.length ? 30 + (rightTitle ? 14 : 0) : 0), T = top + 4, B = bottom - (16 + (downTitle ? 14 : 0)) * zoom;
  const turned = async (str, cx, cy) => { const from = items.length; await label(str, cx, cy, B - T, 'center', 10, true); for (const i of items.slice(from)) i.rot = { a: 90, x: cx, y: cy }; };
  if (upTitle) await turned(upTitle, x + 12, (T + B) / 2);
  if (downTitle) await label(downTitle, (L + R) / 2, B + 22, R - L, 'center', 10, true);
  const pos2 = q => B - (q - base2) / (high2 - base2) * (B - T);
  if (other.length) {
    for (let t = base2; t <= high2 + step2 / 2; t += step2) await label(+t.toPrecision(12), R + 4, pos2(t), 28, 'left');
    if (rightTitle) await turned(rightTitle, x + w - 12, (T + B) / 2);
  }
  const pos = q => flat ? L + (q - low) / (high - low) * (R - L) : B - (q - low) / (high - low) * (B - T);
  for (const t of ticks) {
    const p = pos(t);
    items.push(poly(flat ? [[p, T], [p, B]] : [[L, p], [R, p]], null, '#D9D9D9', 0.5));
    await label(t + (percent ? '%' : ''), flat ? p : L - 4, flat ? B + 8 * zoom : p, flat ? 40 : side / zoom, flat ? 'center' : 'right');
  }
  const xs = scatter ? series.flatMap(s => s.cats.map(Number).filter(q => !isNaN(q))) : [], xMin = Math.min(0, ...xs), xMax = Math.max(1, ...xs);
  const slot = (flat ? B - T : R - L) / count, skip = Math.ceil(count / Math.max(1, Math.floor((flat ? B - T : R - L) / (flat ? 11 : 30))));
  if (scatter) for (let k = 0; k <= 4; k++) await label(+(xMin + (xMax - xMin) * k / 4).toPrecision(4), L + (R - L) * k / 4, B + 8 * zoom, 50);
  else if (!flat && Math.max(...await Promise.all(names.map(t => measureText(t)))) > slot * skip) {
    for (let i = 0; i < count; i += Math.ceil(count / Math.max(1, Math.floor((R - L) / (12 * zoom))))) {
      const cx = L + slot * (i + 0.5), cy = B + 6 * zoom, from = items.length;
      await label(names[i], cx, cy, 60, 'right');
      for (const item of items.slice(from)) item.rot = { a: 45, x: cx, y: cy };
    }
  } else for (let i = 0; i < count; i += skip) await label(names[i], flat ? L - 4 : L + slot * (i + 0.5), flat ? T + slot * (i + 0.5) : B + 8 * zoom, (flat ? side : slot * skip) / zoom, flat ? 'right' : 'center');
  const bars = series.filter(s => s.type === 'bar'), thick = slot * 0.7 / (stacked ? 1 : bars.length || 1), up = Array(count).fill(0), down = Array(count).fill(0), lineUp = Array(count).fill(0);
  for (const s of series) {
    if (s.type === 'bar') {
      const k = bars.indexOf(s);
      for (let i = 0; i < count; i++) {
        const q = v(s, i); if (q === null || q === undefined) continue;
        const base = stacked ? (q > 0 ? up[i] : down[i]) : 0, end = base + q; if (stacked) q > 0 ? up[i] = end : down[i] = end;
        const a = pos(base), b = pos(end), off = slot * i + slot * 0.15 + (stacked ? 0 : k * thick);
        items.push(flat ? box(Math.min(a, b), T + off, Math.abs(b - a), thick, s.color) : box(L + off, Math.min(a, b), thick, Math.abs(b - a), s.color));
        if (s.labels && val(s.labels, 'showVal') === '1') await label(+q.toFixed(2), flat ? Math.max(a, b) + 3 : L + off + thick / 2, flat ? T + off + thick / 2 : Math.min(a, b) - 6, 44, flat ? 'left' : 'center', 8);
      }
    } else {
      const pts = [];
      for (let i = 0; i < count; i++) { const q = v(s, i); if (q === null || q === undefined) continue; const end = stacked ? (lineUp[i] += q) : q; pts.push([scatter ? L + ((+s.cats[i] || 0) - xMin) / (xMax - xMin) * (R - L) : L + slot * (i + 0.5), (s.second ? pos2 : pos)(end)]); }
      if (!pts.length) continue;
      if (s.type === 'area') items.push(poly([[pts[0][0], pos(0)], ...pts, [pts[pts.length - 1][0], pos(0)]], s.color, null, 0, true));
      else if (!scatter) items.push(poly(pts, null, s.color, 2));
      if (s.labels && val(s.labels, 'showVal') === '1') for (let i = 0, k = 0; i < count; i++) { const q = v(s, i); if (q !== null && q !== undefined) { await label(+q.toFixed(2), pts[k][0], pts[k][1] - 7, 44, 'center', 8); k++; } }
      if (scatter) { if (!kid(s.s, 'spPr', 'ln', 'noFill') && kid(s.s, 'spPr', 'ln', 'solidFill')) items.push(poly(pts, null, s.color, 1.5)); for (const p of pts) items.push(box(p[0] - 2, p[1] - 2, 4, 4, s.color)); }
    }
  }
  items.push(poly(flat ? [[pos(0), T], [pos(0), B]] : [[L, pos(0)], [R, pos(0)]], null, '#808080', 0.75));
  return items;
}
