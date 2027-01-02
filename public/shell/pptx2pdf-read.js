// PPTX package: parts, theme colours and what each slide inherits from its layout and master.
import { kids, kid, all } from './excel2pdf-read.js';

const at = (e, n) => e?.getAttribute(n) ?? null;
export const rid = (e, n = 'id') => e?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', n);
export const EMU = 12700;
const PRESET = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500' };

// Office tints and shades in linear light, not on the stored values.
const light = (hex, x, up) => [0, 2, 4].map(i => {
  let v = parseInt(hex.substr(i, 2), 16) / 255;
  v = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  v = up ? v * x + 1 - x : v * x;
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
}).join('');
const toHsl = hex => {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
};
const fromHsl = (h, s, l) => {
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return f(0) + f(8) + f(4);
};

// A DrawingML colour element (or its parent) to { c: '#rrggbb', a: opacity }.
export function colour(node, theme, map, placeholder) {
  if (!node) return null;
  const e = /Clr$/.test(node.localName) ? node : kids(node).find(k => /Clr$/.test(k.localName));
  if (!e) return null;
  const v = at(e, 'val'); let hex, a = 1;
  if (e.localName === 'srgbClr') hex = v;
  else if (e.localName === 'sysClr') hex = at(e, 'lastClr') || (v === 'window' ? 'FFFFFF' : '000000');
  else if (e.localName === 'prstClr') hex = PRESET[v] || '808080';
  else if (e.localName === 'schemeClr') {
    if (v === 'phClr' && placeholder) { hex = placeholder.c.slice(1); a = placeholder.a; } else hex = theme.colours[map[v] || v] || '000000';
  } else return null;
  for (const m of e.children) {
    const x = +at(m, 'val') / 100000;
    if (m.localName === 'alpha') a = x;
    else if (m.localName === 'tint' || m.localName === 'shade') hex = light(hex, x, m.localName === 'tint');
    else if (/^(lumMod|lumOff|satMod)$/.test(m.localName)) { let [h, s, l] = toHsl(hex); if (m.localName === 'lumMod') l *= x; else if (m.localName === 'lumOff') l += x; else s *= x; hex = fromHsl(h, Math.min(1, s), Math.max(0, Math.min(1, l))); }
  }
  return { c: '#' + hex, a };
}

export async function readPptx(buffer) {
  let zip; try { zip = await window.JSZip.loadAsync(buffer); } catch { throw Error('This is not a valid PowerPoint file, or it is damaged.'); }
  const cache = new Map();
  const xml = async p => {
    if (cache.has(p)) return cache.get(p);
    const f = zip.file(p); let root = null;
    if (f) { const d = new DOMParser().parseFromString(await f.async('string'), 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw Error('This PowerPoint file is damaged.'); root = d.documentElement; }
    cache.set(p, root); return root;
  };
  const resolve = (from, t) => { const out = t.startsWith('/') ? [] : from.split('/').slice(0, -1); for (const s of t.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return out.join('/'); };
  const rels = async part => { const map = {}; for (const r of kids(await xml(part.replace(/([^/]*)$/, '_rels/$1.rels')))) map[at(r, 'Id')] = { type: at(r, 'Type').split('/').pop(), path: at(r, 'TargetMode') === 'External' ? at(r, 'Target') : resolve(part, at(r, 'Target')) }; return map; };
  const pres = await xml('ppt/presentation.xml'); if (!pres) throw Error('This is not a PowerPoint presentation.');
  const presRels = await rels('ppt/presentation.xml'), size = kid(pres, 'sldSz');
  const themes = new Map();
  const theme = async path => {
    if (!themes.has(path)) {
      const t = await xml(path), colours = {};
      for (const e of kids(all(t, 'clrScheme')[0])) colours[e.localName] = at(e.firstElementChild, 'lastClr') || at(e.firstElementChild, 'val');
      const fonts = all(t, 'fontScheme')[0], lists = all(t, 'fmtScheme')[0], links = await rels(path);
      themes.set(path, { rels: links, colours, major: at(kid(fonts, 'majorFont', 'latin'), 'typeface') || 'Calibri', minor: at(kid(fonts, 'minorFont', 'latin'), 'typeface') || 'Calibri', fills: kids(kid(lists, 'fillStyleLst')), bgFills: kids(kid(lists, 'bgFillStyleLst')), lines: kids(kid(lists, 'lnStyleLst')), effects: kids(kid(lists, 'effectStyleLst')) });
    }
    return themes.get(path);
  };
  const part = async path => path && { path, root: await xml(path), rels: await rels(path) };
  const of = (p, type) => Object.values(p?.rels || {}).find(r => r.type === type)?.path;
  const slides = []; let hidden = 0;
  for (const id of kids(kid(pres, 'sldIdLst'))) {
    const slide = await part(presRels[rid(id)]?.path);
    if (!slide?.root) continue;
    if (at(slide.root, 'show') === '0') { hidden++; continue; }
    const layout = await part(of(slide, 'slideLayout')), master = await part(of(layout, 'slideMaster'));
    const mapNode = [slide, layout].map(p => kid(p?.root, 'clrMapOvr', 'overrideClrMapping')).find(Boolean) || kid(master?.root, 'clrMap');
    const map = Object.fromEntries([...(mapNode?.attributes || [])].map(a => [a.name, a.value]));
    slides.push({ slide, layout, master, map, theme: await theme(of(master, 'theme')), number: slides.length + 1 });
  }
  return { zip, xml, rels, slides, hidden, width: +at(size, 'cx') / EMU || 960, height: +at(size, 'cy') / EMU || 540, defaults: kid(pres, 'defaultTextStyle') };
}
