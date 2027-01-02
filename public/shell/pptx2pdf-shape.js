// Outlines of preset and custom shapes, as path points inside a box.
import { kids, kid } from './excel2pdf-read.js';

const K = 0.5523;
function ellipseArc(out, cx, cy, rx, ry, from, sweep) {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2))), step = sweep / n, h = 4 / 3 * Math.tan(step / 4);
  for (let i = 0; i < n; i++) { const a = from + i * step, b = a + step; out.push([cx + rx * (Math.cos(a) - h * Math.sin(a)), cy + ry * (Math.sin(a) + h * Math.cos(a)), cx + rx * (Math.cos(b) + h * Math.sin(b)), cy + ry * (Math.sin(b) - h * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b)]); }
}
const polygon = pts => { const d = [...pts, pts[0]].map(p => [...p]); d[0].first = true; return d; };
const oval = (x, y, w, h) => { const d = [Object.assign([x + w, y + h / 2], { first: true })]; ellipseArc(d, x + w / 2, y + h / 2, w / 2, h / 2, 0, Math.PI * 2); return d; };

// Where a preset shape keeps its text, as fractions of its box (left, top, right, bottom).
const TEXT = { ellipse: [0.146, 0.146, 0.854, 0.854], triangle: [0.25, 0.5, 0.75, 1], rtTriangle: [0.08, 0.58, 0.58, 0.92], diamond: [0.25, 0.25, 0.75, 0.75], flowChartDecision: [0.25, 0.25, 0.75, 0.75], chevron: [0.25, 0, 0.75, 1], homePlate: [0, 0, 0.85, 1], rightArrow: [0, 0.25, 0.85, 0.75], leftArrow: [0.15, 0.25, 1, 0.75], star5: [0.31, 0.38, 0.69, 0.77], hexagon: [0.12, 0.12, 0.88, 0.88], octagon: [0.1, 0.1, 0.9, 0.9], donut: [0.2, 0.2, 0.8, 0.8], trapezoid: [0.12, 0.12, 0.88, 1], parallelogram: [0.12, 0.12, 0.88, 0.88] };
export function textRect(spPr, b) {
  const t = TEXT[kid(spPr, 'prstGeom')?.getAttribute('prst')];
  return t ? { x: b.x + t[0] * b.w, y: b.y + t[1] * b.h, w: (t[2] - t[0]) * b.w, h: (t[3] - t[1]) * b.h } : b;
}

// Returns { paths: [{ d, closed }], known }.
export function outline(spPr, x, y, w, h) {
  const adjust = Object.fromEntries(kids(kid(spPr, 'prstGeom', 'avLst'), 'gd').map(g => [g.getAttribute('name'), +g.getAttribute('fmla').split(' ')[1] / 100000]));
  const custom = kid(spPr, 'custGeom');
  if (custom) {
    const paths = [];
    for (const p of kids(kid(custom, 'pathLst'), 'path')) {
      const sx = w / (+p.getAttribute('w') || w * 12700), sy = h / (+p.getAttribute('h') || h * 12700), d = []; let last = [x, y], closed = false;
      const point = e => [x + +e.getAttribute('x') * sx, y + +e.getAttribute('y') * sy];
      for (const c of p.children) {
        const pts = kids(c, 'pt').map(point);
        if (c.localName === 'moveTo') { last = pts[0]; d.push(Object.assign([...last], { first: true })); }
        else if (c.localName === 'lnTo') { last = pts[0]; d.push([...last]); }
        else if (c.localName === 'cubicBezTo') { d.push(pts.flat()); last = pts[2]; }
        else if (c.localName === 'quadBezTo') { const [q, e] = pts; d.push([last[0] + 2 / 3 * (q[0] - last[0]), last[1] + 2 / 3 * (q[1] - last[1]), e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]), ...e]); last = e; }
        else if (c.localName === 'arcTo') {
          const rx = +c.getAttribute('wR') * sx, ry = +c.getAttribute('hR') * sy, a = +c.getAttribute('stAng') / 60000 * Math.PI / 180, s = +c.getAttribute('swAng') / 60000 * Math.PI / 180, cx = last[0] - rx * Math.cos(a), cy = last[1] - ry * Math.sin(a);
          ellipseArc(d, cx, cy, rx, ry, a, s); last = [cx + rx * Math.cos(a + s), cy + ry * Math.sin(a + s)];
        } else if (c.localName === 'close') { closed = true; const start = [...d].reverse().find(q => q.first); if (start) { d.push([start[0], start[1]]); last = [start[0], start[1]]; } }
      }
      if (d.length) paths.push({ d, closed, noFill: p.getAttribute('fill') === 'none', noLine: p.getAttribute('stroke') === '0' });
    }
    return { paths, known: true };
  }
  const name = kid(spPr, 'prstGeom')?.getAttribute('prst') || 'rect', s = Math.min(w, h), R = x + w, B = y + h, cx = x + w / 2, cy = y + h / 2;
  const one = (pts, closed = true) => ({ paths: [{ d: closed ? polygon(pts) : pts.map((p, i) => Object.assign([...p], { first: !i })), closed }], known: true });
  const head = (adjust.adj2 ?? 0.5) * s, shaft = (adjust.adj1 ?? 0.5);
  if (name === 'ellipse' || name === 'flowChartConnector') return { paths: [{ d: oval(x, y, w, h), closed: true }], known: true };
  if (name === 'roundRect' || name === 'flowChartAlternateProcess' || name === 'flowChartTerminator') {
    const r = name === 'flowChartTerminator' ? s / 2 : (adjust.adj ?? 0.16667) * s, k = r * (1 - K);
    const d = [Object.assign([x + r, y], { first: true }), [R - r, y], [R - k, y, R, y + k, R, y + r], [R, B - r], [R, B - k, R - k, B, R - r, B], [x + r, B], [x + k, B, x, B - k, x, B - r], [x, y + r], [x, y + k, x + k, y, x + r, y]];
    return { paths: [{ d, closed: true }], known: true };
  }
  if (name === 'donut') { const t = (adjust.adj ?? 0.25) * s; return { paths: [{ d: [...oval(x, y, w, h), ...oval(x + t, y + t, w - 2 * t, h - 2 * t).map((p, i) => Object.assign(p, { first: !i }))], closed: true, evenOdd: true }], known: true }; }
  if (/^(line|straightConnector1)$/.test(name)) return one([[x, y], [R, B]], false);
  if (/^bentConnector/.test(name)) { const m = x + w * (adjust.adj1 ?? 0.5); return one([[x, y], [m, y], [m, B], [R, B]], false); }
  if (/^curvedConnector/.test(name)) return { paths: [{ d: [Object.assign([x, y], { first: true }), [cx, y, cx, B, R, B]], closed: false }], known: true };
  const inset = (adjust.adj ?? 0.25) * s;
  const shapes = {
    rect: [[x, y], [R, y], [R, B], [x, B]],
    triangle: [[x + w * (adjust.adj ?? 0.5), y], [R, B], [x, B]], rtTriangle: [[x, y], [R, B], [x, B]],
    diamond: [[cx, y], [R, cy], [cx, B], [x, cy]], flowChartDecision: [[cx, y], [R, cy], [cx, B], [x, cy]],
    parallelogram: [[x + inset, y], [R, y], [R - inset, B], [x, B]], flowChartInputOutput: [[x + w / 5, y], [R, y], [R - w / 5, B], [x, B]],
    trapezoid: [[x + inset, y], [R - inset, y], [R, B], [x, B]],
    pentagon: [[cx, y], [R, y + h * 0.38], [x + w * 0.81, B], [x + w * 0.19, B], [x, y + h * 0.38]],
    hexagon: [[x + inset, y], [R - inset, y], [R, cy], [R - inset, B], [x + inset, B], [x, cy]],
    octagon: [[x + inset, y], [R - inset, y], [R, y + inset], [R, B - inset], [R - inset, B], [x + inset, B], [x, B - inset], [x, y + inset]],
    chevron: [[x, y], [R - s / 2, y], [R, cy], [R - s / 2, B], [x, B], [x + s / 2, cy]], homePlate: [[x, y], [R - s / 2, y], [R, cy], [R - s / 2, B], [x, B]],
    rightArrow: [[x, cy - h * shaft / 2], [R - head, cy - h * shaft / 2], [R - head, y], [R, cy], [R - head, B], [R - head, cy + h * shaft / 2], [x, cy + h * shaft / 2]],
    leftArrow: [[R, cy - h * shaft / 2], [x + head, cy - h * shaft / 2], [x + head, y], [x, cy], [x + head, B], [x + head, cy + h * shaft / 2], [R, cy + h * shaft / 2]],
    downArrow: [[cx - w * shaft / 2, y], [cx - w * shaft / 2, B - head], [x, B - head], [cx, B], [R, B - head], [cx + w * shaft / 2, B - head], [cx + w * shaft / 2, y]],
    upArrow: [[cx - w * shaft / 2, B], [cx - w * shaft / 2, y + head], [x, y + head], [cx, y], [R, y + head], [cx + w * shaft / 2, y + head], [cx + w * shaft / 2, B]],
    plus: [[x + inset, y], [R - inset, y], [R - inset, y + inset], [R, y + inset], [R, B - inset], [R - inset, B - inset], [R - inset, B], [x + inset, B], [x + inset, B - inset], [x, B - inset], [x, y + inset], [x + inset, y + inset]],
    star5: Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 : 1; return [cx + w / 2 * 1.05 * r * Math.cos(a), y + h * 0.55 + h / 2 * 1.1 * r * Math.sin(a)]; })
  };
  const found = shapes[name] || (name === 'flowChartProcess' ? shapes.rect : null);
  return { ...one(found || shapes.rect), known: !!found };
}
