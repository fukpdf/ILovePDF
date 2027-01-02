// PowerPoint to PDF on the device: one page per slide, the slide's own size, real text.
import { setup, face, measure, write } from './word2pdf.js';
import { fontKey } from './word2pdf-read.js';
import { kids, kid, all, tint } from './excel2pdf-read.js';
import { drawChart } from './excel2pdf-chart.js';
import { readPptx, colour, rid, EMU } from './pptx2pdf-read.js';
import { outline, textRect, loadShapes } from './pptx2pdf-shape.js';

const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(Error('A converter file could not be loaded. Check your connection once and try again.')); }; document.head.append(s); });
const tick = () => new Promise(r => setTimeout(r));
const ARABIC = /([\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]+(?:[ ]+[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]+)*)/;
const at = (e, n) => e?.getAttribute(n) ?? null;
const pt = (e, n, d = 0) => at(e, n) === null ? d : +at(e, n) / EMU;
const FILL = /^(noFill|solidFill|gradFill|blipFill|pattFill|grpFill)$/;

export async function convert(file, stopped = () => false, progress = () => {}) {
  const engine = await setup();
  if (!window.JSZip) await script('/vendor/jszip@3.10.1/dist/jszip.min.js');
  const check = () => { if (stopped()) throw new DOMException('Cancelled', 'AbortError'); };
  const buffer = await file.arrayBuffer();
  if (new Uint8Array(buffer, 0, 2)[0] === 0xD0) throw Error('This is the old .ppt format (or a password protected file). Open it in PowerPoint, save it as .pptx without a password and try again.');
  progress(5);
  await loadShapes();
  const book = await readPptx(buffer); progress(15);
  if (!book.slides.length) throw Error('There is nothing to print: the presentation has no visible slides.');
  const skipped = new Set(); if (book.hidden) skipped.add(`${book.hidden} hidden slide(s)`);
  let missing = false;
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden';
  const root = host.attachShadow({ mode: 'open' }), css = document.createElement('style'); css.textContent = '*{margin:0;padding:0;box-sizing:content-box}:host{all:initial}.x{font-kerning:normal;text-rendering:geometricPrecision;overflow-wrap:break-word;white-space:pre-wrap;tab-size:4}p{min-height:0}'; root.append(css); document.body.append(host);
  try {
    const faces = new Map(), images = new Map();
    const getFace = async (name, b, i, arabic) => {
      const key = arabic ? (fontKey(name) === 'nastaliq' ? 'nastaliq' : 'naskh') : (k => /naskh|nastaliq/.test(k) ? 'sans' : k)(fontKey(name));
      const id = key + !!b + !!i; if (!faces.has(id)) faces.set(id, await face(key, !!b, !!i));
      return faces.get(id);
    };
    const checkGlyphs = (f, str) => { const b = engine.hb.createBuffer(); b.addText(str); b.guessSegmentProperties(); engine.hb.shape(f.font, b); if (b.json().some(g => !g.g)) missing = true; b.destroy(); };
    const image = async path => {
      if (!images.has(path)) {
        const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[path?.split('.').pop().toLowerCase()];
        let el = null;
        if (type && book.zip.file(path)) { el = new Image(); el.src = URL.createObjectURL(new Blob([await book.zip.file(path).async('uint8array')], { type })); try { await el.decode(); } catch { el = null; } }
        else if (/\.tiff?$/i.test(path || '') && book.zip.file(path)) el = await tiff(await book.zip.file(path).async('arraybuffer'));
        else if (/\.[we]mf$/i.test(path || '') && book.zip.file(path)) el = await metafile(await book.zip.file(path).async('arraybuffer'), /emf$/i.test(path));
        images.set(path, el);
      }
      if (!images.get(path)) skipped.add('pictures that could not be read');
      return images.get(path);
    };

    // Windows metafiles (old clip art and OLE previews) are drawn by rtf.js (MIT) and kept as pictures.
    async function metafile(data, emf) {
      try {
        skipped.add('parts of old Windows drawings (EMF/WMF) may be missing: check those pages');
        const name = emf ? 'EMFJS' : 'WMFJS';
        if (!window[name]) await script(`/vendor/rtf.js@3.0.9/${name}.bundle.min.js`);
        window[name].loggingEnabled(false);
        const v = new DataView(data); let w = 800, h = 600;
        if (emf) { w = v.getInt32(16, true) - v.getInt32(8, true); h = v.getInt32(20, true) - v.getInt32(12, true); }
        else if (v.getUint32(0, true) === 0x9AC6CDD7) { w = v.getInt16(10, true) - v.getInt16(6, true); h = v.getInt16(12, true) - v.getInt16(8, true); }
        w = Math.abs(w) || 800; h = Math.abs(h) || 600;
        const k = 1600 / Math.max(w, h), size = { width: Math.round(w * k) + 'px', height: Math.round(h * k) + 'px', xExt: w, yExt: h, wExt: w, hExt: h, mapMode: 8 };
        const svg = new window[name].Renderer(data).render(size);
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const raw = new Image(); raw.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })); await raw.decode();
        const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(raw, 0, 0, c.width, c.height);
        const el = new Image(); el.src = URL.createObjectURL(await new Promise(r => c.toBlob(r))); await el.decode(); return el;
      } catch { return null; }
    }
    // Browsers cannot show TIFF pictures, so they are decoded here (UTIF.js, MIT).
    async function tiff(data) {
      try {
        if (!window.UTIF) await script('/vendor/utif@3.1.0/UTIF.js');
        const first = window.UTIF.decode(data)[0];
        if (first.t256[0] * first.t257[0] > 4e7) return null;
        window.UTIF.decodeImage(data, first);
        const c = document.createElement('canvas'); c.width = first.width; c.height = first.height;
        c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(window.UTIF.toRGBA8(first).buffer), first.width, first.height), 0, 0);
        const el = new Image(); el.src = URL.createObjectURL(await new Promise(r => c.toBlob(r))); await el.decode(); return el;
      } catch { return null; }
    }
    // "Duotone" recolours a picture between two colours, as themes do for textured backgrounds.
    async function duotone(el, dark, light) {
      const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(el, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height), d = px.data, a = [1, 3, 5].map(j => parseInt(dark.substr(j, 2), 16)), b = [1, 3, 5].map(j => parseInt(light.substr(j, 2), 16));
      for (let i = 0; i < d.length; i += 4) { const t = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; for (let j = 0; j < 3; j++) d[i + j] = a[j] + (b[j] - a[j]) * t; }
      g.putImageData(px, 0, 0);
      const out = new Image(); out.src = URL.createObjectURL(await new Promise(r => c.toBlob(r))); await out.decode(); return out;
    }

    const pages = [];
    for (const [index, ctx] of book.slides.entries()) {
      check(); progress(15 + Math.round(index / book.slides.length * 55)); await tick();
      const { slide, layout, master, theme, map } = ctx;
      const page = { s: { width: book.width, height: book.height }, items: [] }; pages.push(page);
      const clr = (node, ph) => colour(node, theme, map, ph);
      const add = (items, extra) => page.items.push(...items.map(i => ({ ...i, ...extra })));

      // The fill a node declares: null = none declared, false = no fill.
      const fillOf = (node, ph) => {
        const f = node && (FILL.test(node.localName) ? node : kids(node).find(k => FILL.test(k.localName)));
        if (!f) return null;
        if (f.localName === 'noFill') return false;
        if (f.localName === 'solidFill') return clr(f, ph) || false;
        if (f.localName === 'pattFill') return clr(kid(f, 'fgClr'), ph) || false;
        if (f.localName === 'gradFill') {
          const stops = kids(kid(f, 'gsLst'), 'gs').map(g => ({ at: +at(g, 'pos') / 100000, ...clr(g, ph) })).sort((a, b) => a.at - b.at);
          const to = kid(f, 'path', 'fillToRect'), centre = (a, b) => to ? (+at(to, a) / 100000 + 1 - +at(to, b) / 100000) / 2 : 0.5;
          return stops.length ? { ...stops[0], stops, angle: +at(kid(f, 'lin'), 'ang') / 60000 || 0, radial: !!kid(f, 'path'), cx: centre('l', 'r'), cy: centre('t', 'b') } : null;
        }
        if (f.localName === 'blipFill') { const two = kid(f, 'blip', 'duotone'), tones = two && kids(two).map(e => clr(e, ph)?.c); return { blip: f, tones: tones?.length === 2 && tones.every(Boolean) ? tones : null }; }
        return null;
      };
      // Paint one closed path with a solid, gradient or picture fill.
      const paint = async (d2, fill, box, rels, rot) => {
        const d = d2;
        if (!fill) return [];
        if (fill.blip) {
          let el = await image(rels[rid(kid(fill.blip, 'blip'), 'embed')]?.path);
          if (el && fill.tones && el.naturalWidth) el = await duotone(el, ...fill.tones);
          return el ? [{ k: 'img', el, ...box, cp: d, rot }] : [];
        }
        if (!fill.stops) return [{ k: 'path', d, fill: fill.c, alpha: fill.a, rot }];
        // a round gradient is drawn as rings, widest first
        if (fill.radial) {
          const rings = [], M = 40, cx = box.x + box.w * fill.cx, cy = box.y + box.h * fill.cy;
          for (let k = M; k > 0; k--) {
            const t = k / M; let i = fill.stops.findIndex(s => s.at >= t); if (i < 0) i = fill.stops.length - 1;
            const a = fill.stops[Math.max(0, i - 1)], b = fill.stops[i], q = Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at || 1)));
            const c = '#' + [1, 3, 5].map(j => Math.round(parseInt(a.c.substr(j, 2), 16) * (1 - q) + parseInt(b.c.substr(j, 2), 16) * q).toString(16).padStart(2, '0')).join('');
            const ring = outline(null, cx - box.w * t * 1.42, cy - box.h * t * 1.42, box.w * t * 2.84, box.h * t * 2.84, 'ellipse').paths[0].d;
            rings.push(k === M ? { k: 'bg', ...box, c, alpha: a.a, rot } : { k: 'path', d: ring, fill: c, alpha: b.a, rot });
          }
          return rings.map(r => ({ ...r, cp: d2 }));
        }
        // a straight gradient is drawn as thin bands inside the shape
        const out = [], flat = Math.abs(Math.sin(fill.angle * Math.PI / 180)) < 0.7, back = Math.cos(fill.angle * Math.PI / 180) < -0.01 || Math.sin(fill.angle * Math.PI / 180) < -0.01, N = 48;
        for (let k = 0; k < N; k++) {
          let t = (k + 0.5) / N; if (back) t = 1 - t;
          let i = fill.stops.findIndex(s => s.at >= t); if (i < 0) i = fill.stops.length - 1;
          const a = fill.stops[Math.max(0, i - 1)], b = fill.stops[i], q = Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at || 1)));
          const c = '#' + [1, 3, 5].map(j => Math.round(parseInt(a.c.substr(j, 2), 16) * (1 - q) + parseInt(b.c.substr(j, 2), 16) * q).toString(16).padStart(2, '0')).join('');
          const band = flat ? { x: box.x + box.w * k / N, y: box.y, w: box.w / N + 0.4, h: box.h } : { x: box.x, y: box.y + box.h * k / N, w: box.w, h: box.h / N + 0.4 };
          out.push({ k: 'bg', ...band, c, alpha: a.a, cp: d, rot });
        }
        return out;
      };
      const rectPath = b => [Object.assign([b.x, b.y], { first: true }), [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]];

      // Background: slide, else layout, else master.
      const full = { x: 0, y: 0, w: book.width, h: book.height };
      for (const p of [slide, layout, master]) {
        const bg = kid(p?.root, 'cSld', 'bg'); if (!bg) continue;
        let fill = fillOf(kid(bg, 'bgPr'));
        const ref = kid(bg, 'bgRef'); let from = p.rels;
        if (ref) { const i = +at(ref, 'idx'), ph = clr(ref); fill = fillOf(i > 1000 ? theme.bgFills[i - 1001] : theme.fills[i - 1], ph) ?? ph; from = theme.rels; }
        add(await paint(rectPath(full), fill, full, from));
        break;
      }

      const phOf = node => kid(node, node.localName === 'pic' ? 'nvPicPr' : node.localName === 'graphicFrame' ? 'nvGraphicFramePr' : 'nvSpPr', 'nvPr', 'ph');
      // The same placeholder on the layout or master, which gives position and text style.
      const inherited = (p, ph) => {
        if (!p || !ph) return null;
        const list = all(p.root, 'sp').filter(s => phOf(s)), type = at(ph, 'type') || 'body', idx = at(ph, 'idx');
        const norm = t => t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' ? 'body' : t;
        return (p === layout && idx !== null && list.find(s => at(phOf(s), 'idx') === idx)) || list.find(s => norm(at(phOf(s), 'type') || 'body') === norm(type)) || null;
      };

      let ink = { c: '#404040' };
      function mapText() { const e = document.createElementNS('a', 'schemeClr'); e.setAttribute('val', 'tx1'); return e; }

      // Text of one shape or table cell, laid out by the browser.
      async function textBox(body, box, styles, options = {}) {
        const bodies = [...options.bodies || [], body].filter(Boolean).map(b => kid(b, 'bodyPr')).filter(Boolean);
        const prop = (n, d) => { for (let i = bodies.length - 1; i >= 0; i--) if (at(bodies[i], n) !== null) return at(bodies[i], n); return d; };
        const ins = (n, d) => +prop(n, d) / EMU;
        const inset = options.inset || { l: ins('lIns', 91440), r: ins('rIns', 91440), t: ins('tIns', 45720), b: ins('bIns', 45720) };
        const vert = options.vert || prop('vert', 'horz'), turn = vert === 'vert270' ? 90 : /^(vert|eaVert|wordArtVert)/.test(vert) ? -90 : 0;
        const area = turn ? { x: box.x + (box.w - box.h) / 2, y: box.y + (box.h - box.w) / 2, w: box.h, h: box.w } : box;
        const wrap = prop('wrap', 'square') !== 'none', inner = Math.max(2, area.w - inset.l - inset.r), room = area.h - inset.t - inset.b;
        const fit = bodies.map(b => kid(b, 'normAutofit')).filter(Boolean).pop();
        let scale = +at(fit, 'fontScale') / 100000 || 1; const less = +at(fit, 'lnSpcReduction') / 100000 || 0;
        const paragraphs = kids(body, 'p'), text = paragraphs.map(p => all(p, 't').map(t => t.textContent).join('')).join('');
        if (!text.trim()) return { items: [], height: 0 };

        const build = async () => {
          const div = document.createElement('div'); div.className = 'x'; div.style.width = wrap ? inner + 'pt' : 'max-content';
          const numbers = [];
          for (const para of paragraphs) {
            const pPr = kid(para, 'pPr'), level = +at(pPr, 'lvl') || 0;
            // nearest first: paragraph, shape, layout, master, presentation
            const chain = [pPr, ...styles.map(s => kid(s, `lvl${level + 1}pPr`) || kid(s, 'defPPr'))].filter(Boolean);
            const P = n => { for (const c of chain) if (at(c, n) !== null) return at(c, n); return null; };
            const C = n => { for (const c of chain) { const e = kid(c, n); if (e) return e; } return null; };
            const runs = kids(para).filter(e => /^(r|br|fld)$/.test(e.localName));
            const end = kid(para, 'endParaRPr');
            const R = (rPr, n) => { for (const e of [rPr, ...chain.map(c => kid(c, 'defRPr'))]) if (e && at(e, n) !== null) return at(e, n); return null; };
            const Rk = (rPr, test) => { for (const e of [rPr, ...chain.map(c => kid(c, 'defRPr'))]) { const k = e && kids(e).find(test); if (k) return k; } return null; };
            const look = rPr => {
              const size = (+R(rPr, 'sz') || 1800) / 100 * scale, b = /^(1|true)$/.test(R(rPr, 'b')), i = /^(1|true)$/.test(R(rPr, 'i'));
              let name = at(Rk(rPr, k => k.localName === 'latin'), 'typeface') || options.font || '+mn-lt';
              const complex = at(Rk(rPr, k => k.localName === 'cs'), 'typeface');
              name = name.startsWith('+mj') ? theme.major : name.startsWith('+mn') ? theme.minor : name;
              const own = rPr && kids(rPr).find(k => FILL.test(k.localName));
              const inheritedFill = Rk(null, k => k.localName === 'solidFill' || k.localName === 'gradFill');
              const link = rPr && kid(rPr, 'hlinkClick');
              const fill = fillOf(own) || (link ? { c: '#' + (theme.colours.hlink || '0563C1'), a: 1 } : null) || (options.color && !options.colorWeak ? options.color : null) || fillOf(inheritedFill) || options.color || clr(mapText()) || { c: '#000000', a: 1 };
              return { size, b: b || (options.bold && R(rPr, 'b') === null), i, name, complex, color: fill.c || '#000000', u: (R(rPr, 'u') || 'none') !== 'none' || !!link, s: (R(rPr, 'strike') || 'noStrike') !== 'noStrike', cap: R(rPr, 'cap'), base: +R(rPr, 'baseline') || 0, link: link && slide.rels[rid(link)]?.path };
            };
            const p = document.createElement('p'), rtl = /^(1|true)$/.test(P('rtl'));
            p.dir = rtl ? 'rtl' : 'ltr';
            const align = { ctr: 'center', r: 'right', l: 'left', just: 'justify', dist: 'justify' }[P('algn') || options.align] || (rtl ? 'right' : 'left');
            const marL = +P('marL') / EMU || 0, indent = +P('indent') / EMU || 0;
            const first = look(runs.length ? kid(runs[0], 'rPr') : end);
            const line = C('lnSpc'), pct = kid(line, 'spcPct'), exact = kid(line, 'spcPts');
            const space = n => { const e = C(n), a = kid(e, 'spcPct'), b = kid(e, 'spcPts'); return b ? +at(b, 'val') / 100 : a ? +at(a, 'val') / 100000 * first.size * 1.2 : 0; };
            const lh = exact ? +at(exact, 'val') / 100 * scale + 'pt' : String(1.2 * Math.max(0.5, (+at(pct, 'val') / 100000 || 1) - less));
            p.style.cssText = `text-align:${align};line-height:${lh};font-size:${first.size}pt;margin-top:${p && div.childElementCount ? space('spcBef') : 0}pt;margin-bottom:${space('spcAft')}pt;padding-inline-start:${marL}pt;text-indent:${indent}pt`;
            const push = async (str, f, host = p) => {
              for (const part of str.split(ARABIC)) {
                if (!part) continue;
                const arabic = ARABIC.test(part), chosen = await getFace(arabic ? f.complex || f.name : f.name, f.b, f.i, arabic), span = document.createElement('span');
                span.textContent = f.cap === 'all' ? part.toUpperCase() : part; span.w2p = chosen; checkGlyphs(chosen, part.replace(/\s+/g, ' '));
                span.style.cssText = `font-family:"w2p-${chosen.name}","w2p-NotoNaskhArabic-Regular";font-size:${f.base ? f.size * 0.66 : f.size}pt;color:${f.color};${f.base ? `vertical-align:${f.base / 100000 * f.size}pt;line-height:0;` : ''}`;
                if (f.u) span.dataset.u = 1; if (f.s) span.dataset.s = 1; if (f.link) span.dataset.link = f.link;
                host.append(span);
              }
            };
            // bullets and numbers, only on paragraphs that have text
            const marker = chain.map(c => kids(c).find(k => /^bu(None|Char|AutoNum|Blip)$/.test(k.localName))).find(Boolean);
            if (marker && marker.localName !== 'buNone' && runs.some(r => kid(r, 't')?.textContent)) {
              let mark = at(marker, 'char') || '•';
              if (marker.localName === 'buAutoNum') {
                const type = at(marker, 'type') || 'arabicPeriod'; numbers[level] = numbers[level] ? numbers[level] + 1 : +at(marker, 'startAt') || 1; numbers.length = level + 1;
                const n = numbers[level], letter = String.fromCharCode(97 + (n - 1) % 26), roman = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((a, [v, s]) => { while (a.n >= v) { a.s += s; a.n -= v; } return a; }, { n, s: '' }).s;
                let core = /alphaLc/.test(type) ? letter : /alphaUc/.test(type) ? letter.toUpperCase() : /romanLc/.test(type) ? roman : /romanUc/.test(type) ? roman.toUpperCase() : String(n);
                mark = /ParenBoth/.test(type) ? `(${core})` : /ParenR/.test(type) ? core + ')' : /Plain/.test(type) ? core : core + '.';
              } else if (/wingdings|symbol/i.test(at(C('buFont'), 'typeface') || '')) mark = '•';
              const b = document.createElement('span'); b.style.cssText = `display:inline-block;text-indent:0;min-width:${Math.max(0, -indent)}pt`;
              const colourNode = C('buClr'), sizePct = +at(C('buSzPct'), 'val') / 100000 || 1;
              await push(mark + (indent < 0 ? '' : ' '), { ...first, u: false, s: false, link: null, size: first.size * sizePct, color: clr(colourNode)?.c || first.color }, b);
              p.append(b);
            } else if (!runs.some(r => kid(r, 't')?.textContent)) p.style.textIndent = '0';
            for (const run of runs) {
              if (run.localName === 'br') { p.append(document.createElement('br')); continue; }
              const str = at(run, 'type') === 'slidenum' ? String(ctx.number) : kid(run, 't')?.textContent || '';
              await push(str, look(kid(run, 'rPr')));
            }
            if (!p.textContent) p.append(document.createElement('br'));
            div.append(p);
          }
          return div;
        };
        let div, h;
        for (let tries = 0; ; tries++) {
          div = await build(); root.append(div); h = div.getBoundingClientRect().height * 0.75;
          // "shrink text on overflow" that was never recalculated by PowerPoint
          if (!fit || h <= room + 1 || tries >= 8 || scale <= 0.4) break;
          scale *= 0.92; div.remove();
        }
        const rect = div.getBoundingClientRect(), w = rect.width * 0.75;
        const items = measure(div, rect).items; div.remove();
        const anchor = options.anchor || prop('anchor', 't');
        const y = area.y + inset.t + (anchor === 'ctr' ? (room - h) / 2 : anchor === 'b' ? room - h : 0);
        let x = area.x + inset.l;
        if (!wrap) { const a = at(kid(paragraphs[0], 'pPr'), 'algn') || options.align || styles.map(s => at(kid(s, 'lvl1pPr'), 'algn')).find(Boolean); x = a === 'ctr' ? area.x + (area.w - w) / 2 : a === 'r' ? area.x + area.w - inset.r - w : x; }
        const rot = turn ? { a: turn, x: box.x + box.w / 2, y: box.y + box.h / 2 } : undefined;
        return { items: items.map(i => ({ ...i, x: i.x + x, x1: i.x1 + x, x2: i.x2 + x, y: i.y + y, rot })), height: h + inset.t + inset.b };
      }

      const lineOf = (node, ph) => {
        if (!node) return null;
        const fill = fillOf(node, ph);
        if (fill === false) return false;
        if (!fill) return null;
        const dash = at(kid(node, 'prstDash'), 'val');
        return { ...fill, w: pt(node, 'w', 0.75), dash: /dot/i.test(dash) && !/dash/i.test(dash) ? 'dotted' : /dash/i.test(dash) ? 'dashed' : '', head: at(kid(node, 'headEnd'), 'type'), tail: at(kid(node, 'tailEnd'), 'type') };
      };

      // Walk a shape tree. "map_" carries group scaling from child to slide coordinates.
      async function tree(parent, owner, map_, skipHolders) {
        for (let node of kids(parent)) {
          if (node.localName === 'AlternateContent') node = kid(node, 'Fallback')?.firstElementChild || kid(node, 'Choice')?.firstElementChild || node;
          const type = node.localName;
          if (!/^(sp|cxnSp|pic|grpSp|graphicFrame)$/.test(type)) continue;
          const ph = phOf(node);
          if (skipHolders && ph) continue;
          const nv = kids(node).find(k => /^nv/.test(k.localName));
          if (/^(1|true)$/.test(at(kid(nv, 'cNvPr'), 'hidden'))) continue;
          const onLayout = inherited(layout, ph), onMaster = inherited(master, ph);
          const spPr = kid(node, 'spPr') || kid(node, 'grpSpPr');
          const xfrm = kid(spPr, 'xfrm') || kid(node, 'xfrm') || kid(onLayout, 'spPr', 'xfrm') || kid(onMaster, 'spPr', 'xfrm');
          const off = kid(xfrm, 'off'), ext = kid(xfrm, 'ext');
          const box = map_({ x: pt(off, 'x'), y: pt(off, 'y'), w: pt(ext, 'cx'), h: pt(ext, 'cy') });
          const angle = (+at(xfrm, 'rot') || 0) / 60000, flipH = at(xfrm, 'flipH') === '1', flipV = at(xfrm, 'flipV') === '1';
          const rot = angle ? { a: -angle, x: box.x + box.w / 2, y: box.y + box.h / 2 } : undefined;

          if (type === 'grpSp') {
            const co = kid(xfrm, 'chOff'), ce = kid(xfrm, 'chExt'), sx = pt(ce, 'cx') ? pt(ext, 'cx') / pt(ce, 'cx') : 1, sy = pt(ce, 'cy') ? pt(ext, 'cy') / pt(ce, 'cy') : 1;
            const from = page.items.length;
            await tree(node, owner, b => map_({ x: pt(off, 'x') + (b.x - pt(co, 'x')) * sx, y: pt(off, 'y') + (b.y - pt(co, 'y')) * sy, w: b.w * sx, h: b.h * sy }), skipHolders);
            if (rot) for (const i of page.items.slice(from)) i.rot = [].concat(i.rot || [], rot);
            continue;
          }

          if (type === 'pic') {
            const blipFill = kid(node, 'blipFill'), el = await image(owner.rels[rid(kid(blipFill, 'blip'), 'embed')]?.path);
            if (!el) continue;
            const crop = kid(blipFill, 'srcRect'), c = n => +at(crop, n) / 100000 || 0, l = c('l'), t = c('t'), w = box.w / (1 - l - c('r')), h = box.h / (1 - t - c('b'));
            if (!(w > 0 && h > 0 && w < 1e6 && h < 1e6)) continue;
            const shape = outline(spPr, box.x, box.y, box.w, box.h);
            add([{ k: 'img', el, x: box.x - l * w, y: box.y - t * h, w, h, cp: shape.paths[0].d, rot, flipH, flipV, alpha: +at(kid(blipFill, 'blip', 'alphaModFix'), 'amt') / 100000 || 1 }]);
            const ln = lineOf(kid(spPr, 'ln'));
            if (ln) add([{ k: 'path', d: shape.paths[0].d, stroke: ln.c, w: ln.w, dash: ln.dash, alpha: ln.a, rot }]);
            continue;
          }

          if (type === 'graphicFrame') {
            const data = kid(node, 'graphic', 'graphicData'), table = kid(data, 'tbl'), chart = kid(data, 'chart'), smart = kid(data, 'relIds');
            if (table) await drawTable(table, box);
            else if (chart) {
              const path = owner.rels[rid(chart)]?.path, themed = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(n => theme.colours[n] || '808080');
              const labelBody = str => { const d = new DOMParser().parseFromString('<b><bodyPr/><p><r><t/></r></p></b>', 'application/xml').documentElement; all(d, 't')[0].textContent = str; return d; };
              const style = (size, align, bold) => [new DOMParser().parseFromString(`<s><lvl1pPr algn="${{ left: 'l', right: 'r', center: 'ctr' }[align]}"><defRPr sz="${Math.round(size * 100)}" b="${bold ? 1 : 0}"/></lvl1pPr></s>`, 'application/xml').documentElement];
              const label = async (str, x, y, w, size, align, bold) => (await textBox(labelBody(str), { x: x - 20, y, w: w + 40, h: size * 1.4 }, style(size, align, bold), { inset: { l: 20, r: 20, t: 0, b: 0 }, color: ink, anchor: 'ctr' })).items;
              const width = async (str, size) => { const f = await getFace(theme.minor, false, false, ARABIC.test(str)), b = engine.hb.createBuffer(); b.addText(str); b.guessSegmentProperties(); engine.hb.shape(f.font, b); const w = b.json().reduce((a, g) => a + g.ax, 0) / f.upem * size; b.destroy(); return w; };
              const xml = path && await book.xml(path), base = (+at(all(kid(xml, 'txPr'), 'defRPr')[0], 'sz') || 1800) / 100;
              const area = xml && fillOf(kid(xml, 'spPr'));
              if (area) add(await paint(rectPath(box), area, box, await book.rels(path)));
              ink = clr(all(kid(xml, 'txPr'), 'solidFill')[0]) || clr(mapText()) || ink;
              const drawn = xml && await drawChart(xml, box.x, box.y, box.w, box.h, () => null, themed, label, width, base / 12);
              if (drawn) add(drawn); else { skipped.add('some chart types'); add(await label('Chart type not supported', box.x, box.y + box.h / 2, box.w, 12, 'center')); }
            } else if (smart) {
              // PowerPoint keeps a drawn copy of every SmartArt graphic
              const model = owner.rels[rid(smart, 'dm')]?.path;
              const dataXml = model && await book.xml(model), id = at(all(dataXml, 'dataModelExt')[0], 'relId');
              const drawing = owner.rels[id]?.path || Object.values(owner.rels).find(r => r.type === 'diagramDrawing')?.path;
              const dx = drawing && await book.xml(drawing);
              if (dx) await tree(kid(dx, 'spTree'), { rels: await book.rels(drawing) }, b => ({ x: box.x + b.x, y: box.y + b.y, w: b.w, h: b.h }));
              else skipped.add('SmartArt without a saved drawing');
            } else {
              const saved = all(data, 'pic')[0];
              let path = saved && owner.rels[rid(all(saved, 'blip')[0], 'embed')]?.path;
              // older files keep the preview in a VML drawing, matched by shape id
              const spid = all(data, 'oleObj')[0]?.getAttribute('spid');
              for (const vml of path || !spid ? [] : Object.values(owner.rels).filter(r => r.type === 'vmlDrawing')) {
                const text = await book.zip.file(vml.path)?.async('string') || '';
                const shape = text.split('<v:shape ').find(part => part.includes(`"${spid}"`)), id = /o:relid="([^"]+)"/.exec(shape || '')?.[1];
                if (id) path = (await book.rels(vml.path))[id]?.path;
              }
              const el = path && await image(path);
              if (el) add([{ k: 'img', el, ...box }]); else skipped.add('embedded objects without a usable preview');
            }
            continue;
          }

          // shapes and connectors
          const style = kid(node, 'style');
          const fromStyle = (name, list) => { const ref = kid(style, name), i = +at(ref, 'idx'); if (!ref || !i) return null; return { node: list[(i > 1000 ? i - 1001 : i - 1)], colour: clr(ref) }; };
          const sources = [spPr, kid(onLayout, 'spPr'), kid(onMaster, 'spPr')];
          let fill = sources.map(s => fillOf(s)).find(f => f !== null);
          if (fill === undefined) { const s = fromStyle('fillRef', theme.fills); fill = s ? fillOf(s.node, s.colour) ?? s.colour : false; }
          let line = sources.map(s => lineOf(kid(s, 'ln'))).find(l => l !== null);
          const styled = fromStyle('lnRef', theme.lines);
          if (line === undefined) line = styled?.colour ? { ...styled.colour, w: pt(styled.node, 'w', 0.75), head: at(kid(kid(spPr, 'ln'), 'headEnd'), 'type'), tail: at(kid(kid(spPr, 'ln'), 'tailEnd'), 'type') } : false;
          // outer shadow: the shape's own, else the one its style refers to
          const effects = kid(spPr, 'effectLst') || kid(theme.effects[+at(kid(style, 'effectRef'), 'idx') - 1], 'effectLst');
          const drop = kid(effects, 'outerShdw'), shade = drop && clr(drop, clr(kid(style, 'effectRef')));
          if (kids(effects).some(e => e.localName !== 'outerShdw')) skipped.add('glow, reflection and soft edges');
          const shape = outline(spPr || kid(onLayout, 'spPr'), box.x, box.y, box.w, box.h);
          if (!shape.known && (fill || line)) skipped.add('some shape outlines (drawn as rectangles)');
          for (const path of shape.paths) {
            const mirror = (v, i) => i % 2 ? (flipV ? 2 * box.y + box.h - v : v) : (flipH ? 2 * box.x + box.w - v : v);
            const d = path.d.map(q => Object.assign(q.map(mirror), { first: q.first }));
            if (path.closed && !path.noFill) {
              if (shade && fill) {
                const a = (+at(drop, 'dir') || 0) / 60000 * Math.PI / 180, far = pt(drop, 'dist'), dx = far * Math.cos(a), dy = far * Math.sin(a);
                add([{ k: 'path', d: d.map(q => Object.assign(q.map((v, i) => v + (i % 2 ? dy : dx)), { first: q.first })), fill: shade.c, alpha: shade.a * 0.7, rot }]);
              }
              // a gradient covers the whole outline, which may reach past the box (callout tails)
              const xs = d.flatMap(q => q.filter((_, i) => !(i % 2))), ys = d.flatMap(q => q.filter((_, i) => i % 2));
              const cover = { x: Math.min(box.x, ...xs), y: Math.min(box.y, ...ys) }; cover.w = Math.max(box.x + box.w, ...xs) - cover.x; cover.h = Math.max(box.y + box.h, ...ys) - cover.y;
              const dim = c => c && ({ ...c, c: '#' + tint(c.c.slice(1), path.shade) });
              add(await paint(d, path.shade && fill?.c ? { ...dim(fill), ...(fill.stops && { stops: fill.stops.map(dim), angle: fill.angle, radial: fill.radial, cx: fill.cx, cy: fill.cy }) } : fill, fill?.blip ? box : cover, owner.rels, rot));
            }
            if (line && !path.noLine) {
              add([{ k: 'path', d, stroke: line.c, w: line.w, dash: line.dash, alpha: line.a, rot }]);
              if (!path.closed) for (const [end, tip, from] of [[line.head, d[0], d[1]], [line.tail, d[d.length - 1], d[d.length - 2]]]) {
                if (!end || end === 'none' || !from) continue;
                const p = tip.slice(-2), q = from.slice(-2), a = Math.atan2(p[1] - q[1], p[0] - q[0]), n = Math.max(5, line.w * 3.5);
                const head = [p, [p[0] - n * Math.cos(a - 0.42), p[1] - n * Math.sin(a - 0.42)], [p[0] - n * Math.cos(a + 0.42), p[1] - n * Math.sin(a + 0.42)], p].map(v => [...v]); head[0].first = true;
                add([{ k: 'path', d: head, fill: line.c, alpha: line.a, rot }]);
              }
            }
          }
          const body = kid(node, 'txBody');
          if (body) {
            const holder = at(ph, 'type') || (ph ? 'body' : null);
            const masterStyle = kid(master?.root, 'txStyles', /title|ctrTitle/i.test(holder) ? 'titleStyle' : holder && !/dt|ftr|sldNum/.test(holder) ? 'bodyStyle' : 'otherStyle');
            const styles = [kid(body, 'lstStyle'), kid(onLayout, 'txBody', 'lstStyle'), kid(onMaster, 'txBody', 'lstStyle'), ph ? masterStyle : null, ph ? null : book.defaults, ph ? book.defaults : masterStyle].filter(Boolean);
            const fontRef = kid(style, 'fontRef'), refColour = clr(fontRef);
            const { items } = await textBox(body, textRect(spPr, box), styles, { bodies: [kid(onMaster, 'txBody'), kid(onLayout, 'txBody')], color: refColour, font: at(fontRef, 'idx') === 'major' || /title/i.test(holder) ? '+mj-lt' : '+mn-lt' });
            // text turns with its shape
            add(items, rot ? { rot } : {});
          }
        }
      }

      async function drawTable(table, box) {
        const cols = kids(kid(table, 'tblGrid'), 'gridCol').map(c => pt(c, 'w')), rows = kids(table, 'tr');
        const X = cols.reduce((a, w) => [...a, a[a.length - 1] + w], [box.x]), heights = rows.map(r => pt(r, 'h'));
        const props = kid(table, 'tblPr'), flag = n => at(props, n) === '1';
        const styled = !!kid(props, 'tableStyleId');
        const accent = '#' + (theme.colours.accent1 || '4472C4');
        const light = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.substr(i, 2), 16) * 0.2 + 204).toString(16).padStart(2, '0')).join('');
        const cells = [];
        for (const [r, row] of rows.entries()) {
          for (const [c, cell] of kids(row, 'tc').entries()) {
            if (at(cell, 'hMerge') === '1' || at(cell, 'vMerge') === '1') continue;
            const w = X[c + (+at(cell, 'gridSpan') || 1)] - X[c], span = +at(cell, 'rowSpan') || 1, tcPr = kid(cell, 'tcPr');
            const head = (flag('firstRow') && r === 0) || (flag('firstCol') && c === 0), body = kid(cell, 'txBody');
            const inset = { l: pt(tcPr, 'marL', 7.2), r: pt(tcPr, 'marR', 7.2), t: pt(tcPr, 'marT', 3.6), b: pt(tcPr, 'marB', 3.6) };
            const options = { inset, vert: at(tcPr, 'vert'), anchor: at(tcPr, 'anchor') || 't', color: head && styled ? { c: '#FFFFFF' } : null, bold: head };
            const styles = [kid(body, 'lstStyle'), book.defaults].filter(Boolean);
            // sideways text follows the row, it does not set its height
            const need = options.vert && options.vert !== 'horz' ? 0 : (await textBox(body, { x: X[c], y: 0, w, h: 0 }, styles, options)).height;
            if (span === 1) heights[r] = Math.max(heights[r], need);
            cells.push({ r, c, w, span, tcPr, body, styles, options, head });
          }
        }
        const Y = heights.reduce((a, h) => [...a, a[a.length - 1] + h], [box.y]);
        const edges = [];
        for (const cell of cells) {
          const area = { x: X[cell.c], y: Y[cell.r], w: cell.w, h: Y[Math.min(rows.length, cell.r + cell.span)] - Y[cell.r] };
          let fill = fillOf(cell.tcPr);
          if (fill === null && styled) fill = cell.head ? { c: accent, a: 1 } : flag('bandRow') && (cell.r - (flag('firstRow') ? 1 : 0)) % 2 === 0 ? { c: light(accent), a: 1 } : { c: '#F2F5FA', a: 1 };
          add(await paint(rectPath(area), fill, area, slide.rels));
          for (const [tag, x1, y1, x2, y2] of [['lnL', 0, 0, 0, 1], ['lnR', 1, 0, 1, 1], ['lnT', 0, 0, 1, 0], ['lnB', 0, 1, 1, 1]]) {
            let line = lineOf(kid(cell.tcPr, tag));
            if (line === null && styled) line = { c: '#FFFFFF', w: 1, a: 1 };
            if (line) edges.push({ k: 'path', d: [Object.assign([area.x + x1 * area.w, area.y + y1 * area.h], { first: true }), [area.x + x2 * area.w, area.y + y2 * area.h]], stroke: line.c, w: line.w, dash: line.dash });
          }
          cell.area = area;
        }
        add(edges);
        for (const cell of cells) add((await textBox(cell.body, cell.area, cell.styles, cell.options)).items);
      }

      const same = b => b, show = p => p && at(p.root, 'showMasterSp') !== '0';
      if (show(slide) && show(layout) && master) await tree(kid(master.root, 'cSld', 'spTree'), master, same, true);
      if (show(slide) && layout) await tree(kid(layout.root, 'cSld', 'spTree'), layout, same, true);
      await tree(kid(slide.root, 'cSld', 'spTree'), slide, same);
    }
    check(); progress(72);
    // write() draws fills, pictures, lines, paths, then text. A slide needs its own stacking order,
    // so every item goes into a layer of its own, in order.
    const bytes = await write(pages.map(p => ({ ...p, ordered: true })), check, progress);
    if (missing) skipped.add('some characters the converter has no font for (for example Chinese or emoji)');
    return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: file.name.replace(/\.pptx?$/i, '') + '.pdf', skipped: [...skipped], pages: pages.length };
  } finally { host.remove(); }
}
