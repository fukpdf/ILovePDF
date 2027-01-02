// Outlines of preset and custom shapes, as path points inside a box.
import { kids, kid } from './excel2pdf-read.js';

function ellipseArc(out, cx, cy, rx, ry, from, sweep) {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2))), step = sweep / n, h = 4 / 3 * Math.tan(step / 4);
  for (let i = 0; i < n; i++) { const a = from + i * step, b = a + step; out.push([cx + rx * (Math.cos(a) - h * Math.sin(a)), cy + ry * (Math.sin(a) + h * Math.cos(a)), cx + rx * (Math.cos(b) + h * Math.sin(b)), cy + ry * (Math.sin(b) - h * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b)]); }
}
// Shapes name their points through guide formulas (ECMA-376 20.1.9.11).
function guides(custom, w, h, own) {
  const ss = Math.min(w, h), v = { w, h, ss, ls: Math.max(w, h), l: 0, t: 0, r: w, b: h, hc: w / 2, vc: h / 2, cd2: 10800000, cd4: 5400000, cd8: 2700000, '3cd4': 16200000, '3cd8': 8100000, '5cd8': 13500000, '7cd8': 18900000 };
  for (const n of [2, 3, 4, 5, 6, 8, 10, 12, 32]) { v['wd' + n] = w / n; v['hd' + n] = h / n; v['ssd' + n] = ss / n; }
  const val = t => t in v ? v[t] : +t || 0, rad = a => a / 60000 * Math.PI / 180;
  for (const list of ['avLst', 'gdLst']) for (const g of kids(kid(custom, list), 'gd')) {
    // the slide's own adjustment handles replace the preset's
    const [op, ...args] = (own?.[g.getAttribute('name')] || g.getAttribute('fmla')).trim().split(/\s+/), [x = 0, y = 0, z = 0] = args.map(val);
    const out = { val: () => x, '*/': () => x * y / z, '+-': () => x + y - z, '+/': () => (x + y) / z, '?:': () => x > 0 ? y : z, abs: () => Math.abs(x), at2: () => Math.atan2(y, x) * 180 / Math.PI * 60000, cat2: () => x * Math.cos(Math.atan2(z, y)), sat2: () => x * Math.sin(Math.atan2(z, y)), cos: () => x * Math.cos(rad(y)), sin: () => x * Math.sin(rad(y)), tan: () => x * Math.tan(rad(y)), max: () => Math.max(x, y), min: () => Math.min(x, y), mod: () => Math.hypot(x, y, z), pin: () => Math.min(Math.max(y, x), z), sqrt: () => Math.sqrt(x) }[op]?.();
    v[g.getAttribute('name')] = Number.isFinite(out) ? out : 0;
  }
  return val;
}

// Every preset shape of PowerPoint, as published with the format (Apache POI's copy, Apache-2.0).
let presets;
export async function loadShapes() {
  if (presets) return;
  const answer = await fetch('/vendor/ooxml-shapes@1/presets.xml');
  if (!answer.ok) throw Error('A converter file could not be loaded. Check your connection once and try again.');
  presets = new Map([...new DOMParser().parseFromString(await answer.text(), 'application/xml').documentElement.children].map(e => [e.localName, e]));
}
function geometry(spPr, w, h, name) {
  const custom = !name && kid(spPr, 'custGeom'), preset = name || kid(spPr, 'prstGeom')?.getAttribute('prst') || 'rect';
  const own = Object.fromEntries(kids(kid(spPr, 'prstGeom', 'avLst'), 'gd').map(g => [g.getAttribute('name'), g.getAttribute('fmla')]));
  const def = custom || presets.get(preset) || presets.get('rect');
  return { def, known: !!(custom || presets.get(preset)), value: guides(def, w * 12700, h * 12700, custom ? null : own) };
}

// Where a shape keeps its text.
export function textRect(spPr, b) {
  const { def, value } = geometry(spPr, b.w, b.h), r = kid(def, 'rect');
  if (!r) return b;
  const [l, t, right, bottom] = ['l', 't', 'r', 'b'].map(n => value(r.getAttribute(n)) / 12700);
  return right > l && bottom > t ? { x: b.x + l, y: b.y + t, w: right - l, h: bottom - t } : b;
}

// Returns { paths: [{ d, closed }], known }.
export function outline(spPr, x, y, w, h, name) {
  const { def, known, value } = geometry(spPr, w, h, name), paths = [];
  for (const p of kids(kid(def, 'pathLst'), 'path')) {
    // without a size of its own, a path is measured in the shape's EMUs
    const sx = p.getAttribute('w') ? w / +p.getAttribute('w') : 1 / 12700, sy = p.getAttribute('h') ? h / +p.getAttribute('h') : 1 / 12700, d = []; let last = [x, y], closed = false;
    const point = e => [x + value(e.getAttribute('x')) * sx, y + value(e.getAttribute('y')) * sy];
    for (const c of p.children) {
      const pts = kids(c, 'pt').map(point);
      if (c.localName === 'moveTo') { last = pts[0]; d.push(Object.assign([...last], { first: true })); }
      else if (c.localName === 'lnTo') { last = pts[0]; d.push([...last]); }
      else if (c.localName === 'cubicBezTo') { d.push(pts.flat()); last = pts[2]; }
      else if (c.localName === 'quadBezTo') { const [q, e] = pts; d.push([last[0] + 2 / 3 * (q[0] - last[0]), last[1] + 2 / 3 * (q[1] - last[1]), e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]), ...e]); last = e; }
      else if (c.localName === 'arcTo') {
        const rx = value(c.getAttribute('wR')) * sx, ry = value(c.getAttribute('hR')) * sy, angle = n => value(c.getAttribute(n)) / 60000 * Math.PI / 180;
        // angles are seen on the shape, so they are converted to the ellipse's own parameter
        const turn = t => Math.atan2(Math.sin(t) * rx, Math.cos(t) * ry), st = angle('stAng'), sw = angle('swAng'), a = turn(st);
        let s = turn(st + sw) - a; if (sw > 0 && s <= 0) s += Math.PI * 2; if (sw < 0 && s >= 0) s -= Math.PI * 2; if (Math.abs(sw) >= Math.PI * 2 - 1e-6) s = Math.sign(sw) * Math.PI * 2;
        const cx = last[0] - rx * Math.cos(a), cy = last[1] - ry * Math.sin(a);
        ellipseArc(d, cx, cy, rx, ry, a, s); last = [cx + rx * Math.cos(a + s), cy + ry * Math.sin(a + s)];
      } else if (c.localName === 'close') { closed = true; const start = [...d].reverse().find(q => q.first); if (start) { d.push([start[0], start[1]]); last = [start[0], start[1]]; } }
    }
    if (d.length) paths.push({ d, closed, shade: { darken: -0.4, darkenLess: -0.2, lighten: 0.4, lightenLess: 0.2 }[p.getAttribute('fill')], noFill: p.getAttribute('fill') === 'none', noLine: /^(0|false)$/.test(p.getAttribute('stroke')) });
  }
  return { paths, known };
}
