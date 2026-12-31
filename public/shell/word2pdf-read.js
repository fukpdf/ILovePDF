// DOCX -> plain HTML for layout. Sizes stay in points so the browser lays pages out like a word processor.
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const kids = (e, n) => e ? [...e.children].filter(c => !n || c.localName === n) : [];
const kid = (e, ...path) => path.reduce((x, n) => x && [...x.children].find(c => c.localName === n), e);
const val = (e, n = 'val') => e ? (e.getAttributeNS(W, n) || e.getAttribute('w:' + n) || e.getAttribute(n)) : null;
const on = e => !!e && !['0', 'false', 'none', 'off'].includes(val(e));
// Twentieths of a point, or a measure with its unit (the "strict" format).
const tw = v => { const m = /^(-?[\d.]+)(pt|mm|cm|in|pc)$/.exec(v || ''); return m ? m[1] * { pt: 1, mm: 2.8346, cm: 28.346, in: 72, pc: 12 }[m[2]] : (+v || 0) / 20; };
const ARABIC = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;

// Metric-compatible open fonts stand in for the Office ones.
export const fontKey = (name = '') => {
  const n = name.toLowerCase().replace(/[^a-z]/g, '');
  if (/nastaliq|nastaleeq|mehr|alvi/.test(n)) return 'nastaliq';
  if (/naskh|arabic|amiri|scheherazade|urdu|kufi|majalla/.test(n)) return 'naskh';
  if (/calibri|carlito|aptos|segoe|candara|corbel/.test(n)) return 'carlito';
  if (/cambria|caladea/.test(n)) return 'caladea';
  if (/courier|consolas|mono|console/.test(n)) return 'mono';
  if (/arial|helvetica|verdana|tahoma|sans|trebuchet|gothic/.test(n)) return 'sans';
  if (/times|georgia|serif|garamond|book|antiqua|minion/.test(n)) return 'serif';
  return n ? 'carlito' : 'serif';
};

export async function readDocx(file) {
  if (!window.JSZip) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
  let zip; try { zip = await JSZip.loadAsync(await file.arrayBuffer()); } catch { throw Error('This is not a valid .docx file.'); }
  const xml = async p => { const f = zip.file(p); if (!f) return null; const d = new DOMParser().parseFromString(await f.async('string'), 'application/xml'); if (d.querySelector('parsererror')) throw Error('This Word file is damaged.'); return d.documentElement; };
  const relsOf = async part => {
    const x = await xml(part.replace(/([^/]+)$/, '_rels/$1.rels')), map = {};
    for (const r of kids(x)) { const t = r.getAttribute('Target'); map[r.getAttribute('Id')] = r.getAttribute('TargetMode') === 'External' ? t : (t.startsWith('/') ? t.slice(1) : 'word/' + t); }
    return map;
  };
  const doc = await xml('word/document.xml');
  if (!doc) throw Error('This is not a Word document.');
  const styles = await xml('word/styles.xml'), numbering = await xml('word/numbering.xml'), settings = await xml('word/settings.xml'), theme = await xml('word/theme/theme1.xml'), rels = await relsOf('word/document.xml');
  const themeFont = kind => { const all = theme?.getElementsByTagName('a:' + kind + 'Font')[0]; return all?.getElementsByTagName('a:latin')[0]?.getAttribute('typeface') || ''; };
  const themes = { major: themeFont('major'), minor: themeFont('minor') };
  const byId = {}; let normal = null, normalTable = null;
  for (const s of kids(styles, 'style')) { byId[val(s, 'styleId')] = s; if (['1', 'true', 'on'].includes(val(s, 'default'))) { if (val(s, 'type') === 'paragraph') normal = s; if (val(s, 'type') === 'table') normalTable = s; } }
  const chain = id => { const out = []; for (let s = byId[id], k = 0; s && k < 12; s = byId[val(kid(s, 'basedOn'))], k++) out.unshift(s); return out; };

  // Properties are merged from the weakest source to the strongest.
  const readRun = (rPr, to) => {
    for (const e of kids(rPr)) {
      const n = e.localName, v = val(e);
      if (n === 'b') to.b = on(e); else if (n === 'i') to.i = on(e); else if (n === 'bCs') to.bCs = on(e); else if (n === 'iCs') to.iCs = on(e);
      else if (n === 'u') to.u = v !== 'none'; else if (n === 'strike' || n === 'dstrike') to.strike = on(e); else if (n === 'caps' || n === 'smallCaps') to[n] = on(e);
      else if (n === 'vanish') to.vanish = on(e); else if (n === 'sz') to.size = v / 2; else if (n === 'szCs') to.sizeCs = v / 2;
      else if (n === 'color') to.color = v === 'auto' ? null : v; else if (n === 'highlight') to.highlight = v === 'none' ? null : v;
      else if (n === 'shd') to.shade = fill(e); else if (n === 'vertAlign') to.vert = v; else if (n === 'rtl') to.rtl = on(e);
      else if (n === 'rFonts') {
        const t = val(e, 'asciiTheme'); if (t) to.font = themes[t.startsWith('major') ? 'major' : 'minor']; else if (val(e, 'ascii')) to.font = val(e, 'ascii');
        const c = val(e, 'cs'); if (c) to.fontCs = c;
      }
    }
    return to;
  };
  const fill = e => { const f = val(e, 'fill'); return f && f !== 'auto' ? f : null; };
  const readPara = (pPr, to) => {
    for (const e of kids(pPr)) {
      const n = e.localName;
      if (n === 'jc') to.jc = val(e); else if (n === 'bidi') to.bidi = on(e);
      else if (n === 'spacing') { for (const k of ['before', 'after', 'line', 'lineRule', 'beforeAutospacing', 'afterAutospacing']) if (val(e, k) !== null && val(e, k) !== '') to[k] = val(e, k); }
      else if (n === 'ind') { for (const k of ['left', 'right', 'start', 'end', 'firstLine', 'hanging']) if (val(e, k)) { to[k === 'start' ? 'left' : k === 'end' ? 'right' : k] = tw(val(e, k)); if (k === 'firstLine') delete to.hanging; if (k === 'hanging') delete to.firstLine; } }
      else if (['keepNext', 'keepLines', 'pageBreakBefore', 'contextualSpacing', 'widowControl'].includes(n)) to[n] = on(e);
      else if (n === 'numPr') { const id = val(kid(e, 'numId')), l = val(kid(e, 'ilvl')); if (id !== null) to.numId = id; if (l !== null) to.ilvl = +l; }
      else if (n === 'tabs') { to.tabs = (to.tabs || []).slice(); for (const t of kids(e, 'tab')) { const pos = tw(val(t, 'pos')); to.tabs = to.tabs.filter(x => Math.abs(x.pos - pos) > 0.1); if (val(t) !== 'clear') to.tabs.push({ pos, kind: val(t), leader: val(t, 'leader') }); } }
      else if (n === 'shd') to.shade = fill(e); else if (n === 'pBdr') to.borders = Object.fromEntries(kids(e).map(b => [b.localName === 'start' ? 'left' : b.localName === 'end' ? 'right' : b.localName, border(b)]));
    }
    return to;
  };
  const border = b => { const s = val(b); return !s || s === 'nil' || s === 'none' ? null : { w: Math.max(0.5, (+val(b, 'sz') || 4) / 8) * (s === 'double' ? 3 : 1), c: val(b, 'color') && val(b, 'color') !== 'auto' ? val(b, 'color') : '000000', s: s === 'double' ? 'double' : /dot/.test(s) ? 'dotted' : /dash/.test(s) ? 'dashed' : 'solid', space: +val(b, 'space') || 0 }; };
  const baseRun = readRun(kid(styles, 'docDefaults', 'rPrDefault', 'rPr'), { size: 10, font: themes.minor && !styles ? themes.minor : 'Times New Roman' });
  const basePara = readPara(kid(styles, 'docDefaults', 'pPrDefault', 'pPr'), {});

  // Lists
  const abstract = {}, nums = {}, counters = {};
  for (const a of kids(numbering, 'abstractNum')) abstract[val(a, 'abstractNumId')] = a;
  for (const n of kids(numbering, 'num')) nums[val(n, 'numId')] = n;
  const level = (numId, ilvl) => {
    const num = nums[numId]; if (!num) return null;
    let a = abstract[val(kid(num, 'abstractNumId'))];
    const link = val(kid(a, 'numStyleLink')); if (link) { const id = val(kid(byId[link], 'pPr', 'numPr', 'numId')); a = abstract[val(kid(nums[id], 'abstractNumId'))] || a; }
    const over = kids(num, 'lvlOverride').find(o => +val(o, 'ilvl') === ilvl);
    const l = kid(over, 'lvl') || kids(a, 'lvl').find(x => +val(x, 'ilvl') === ilvl);
    return l && { l, start: +(val(kid(over, 'startOverride')) ?? val(kid(l, 'start')) ?? 1), key: val(a, 'abstractNumId') };
  };
  const roman = n => [['m', 1000], ['cm', 900], ['d', 500], ['cd', 400], ['c', 100], ['xc', 90], ['l', 50], ['xl', 40], ['x', 10], ['ix', 9], ['v', 5], ['iv', 4], ['i', 1]].reduce((s, [r, v]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
  const letter = n => String.fromCharCode(97 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1);
  const format = (n, f) => f === 'lowerLetter' ? letter(n) : f === 'upperLetter' ? letter(n).toUpperCase() : f === 'lowerRoman' ? roman(n) : f === 'upperRoman' ? roman(n).toUpperCase() : f === 'arabicAbjad' || f === 'arabicAlpha' ? 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'[(n - 1) % 28] : f === 'decimalZero' && n < 10 ? '0' + n : f === 'none' ? '' : String(n);
  const label = (numId, ilvl) => {
    const lv = level(numId, ilvl); if (!lv) return null;
    const c = counters[lv.key] ||= []; c[ilvl] = c[ilvl] === undefined ? lv.start : c[ilvl] + 1; c.length = ilvl + 1;
    const fmt = val(kid(lv.l, 'numFmt'));
    let text = val(kid(lv.l, 'lvlText')) || '';
    if (fmt === 'bullet') text = /[\uF000-\uF0FF]/.test(text) ? (text === '\uF0D8' ? '➢' : text === '\uF0FC' ? '✓' : text === '\uF0A7' ? '▪' : '•') : text || '•';
    else text = text.replace(/%(\d)/g, (m, d) => { const k = d - 1, other = level(numId, k); return format(c[k] ?? other?.start ?? 1, val(kid(other?.l, 'numFmt'))); });
    return { text, level: lv.l, suffix: val(kid(lv.l, 'suff')) || 'tab' };
  };

  const images = new Map();
  const image = async target => {
    if (!images.has(target)) {
      const f = zip.file(target), ext = target.split('.').pop().toLowerCase(), type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' }[ext];
      images.set(target, f && type ? URL.createObjectURL(new Blob([await f.async('uint8array')], { type })) : null);
    }
    return images.get(target);
  };

  const skipped = new Set(), footnotes = await xml('word/footnotes.xml'), endnotes = await xml('word/endnotes.xml'), usedNotes = [];
  const el = (tag, style) => { const e = document.createElement(tag); if (style) Object.assign(e.style, style); return e; };
  const HIGHLIGHT = { yellow: 'ffff00', green: '00ff00', cyan: '00ffff', magenta: 'ff00ff', blue: '0000ff', red: 'ff0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'c0c0c0', black: '000000' };

  // One run of text. Arabic-script letters take the complex-script font, size and weight.
  const textSpans = (text, r, into) => {
    if (r.caps) text = text.toUpperCase();
    const bits = ARABIC.test(text) ? text.match(/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u200C\u200D]+|[^\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u200C\u200D]+/g) : [text];
    for (const t of bits) {
      const cs = ARABIC.test(t) || (r.rtl && !/[A-Za-z0-9]/.test(t));
      let key = fontKey(cs ? r.fontCs || r.font : r.font); if (cs && key !== 'nastaliq') key = 'naskh';
      let size = (cs ? r.sizeCs || r.size : r.size) || 10;
      const s = el('span'); s.textContent = t;
      s.dataset.font = key; if (cs ? r.bCs : r.b) s.dataset.b = 1; if (cs ? r.iCs : r.i) s.dataset.i = 1;
      if (r.vert === 'superscript' || r.vert === 'subscript') { s.style.verticalAlign = r.vert === 'superscript' ? 'super' : 'sub'; size *= 0.65; }
      if (r.smallCaps && !r.caps) s.style.fontVariant = 'small-caps';
      s.style.fontSize = size + 'pt'; if (r.color) s.style.color = '#' + r.color;
      const bg = r.highlight ? HIGHLIGHT[r.highlight] : r.shade; if (bg) s.dataset.bg = bg;
      if (r.u) s.dataset.u = 1; if (r.strike) s.dataset.s = 1; if (r.link) s.dataset.link = r.link;
      into.append(s);
    }
  };

  // ctx: { rels, table: run/paragraph properties of the surrounding table style, field }
  async function paragraph(p, ctx) {
    const pPr = kid(p, 'pPr'), styleId = val(kid(pPr, 'pStyle')) || (normal && val(normal, 'styleId'));
    const P = { ...basePara }, R = { ...baseRun };
    for (const s of ctx.table) { readPara(kid(s, 'pPr'), P); readRun(kid(s, 'rPr'), R); }
    for (const s of chain(styleId)) { readPara(kid(s, 'pPr'), P); readRun(kid(s, 'rPr'), R); }
    const direct = readPara(pPr, {});
    const numId = direct.numId ?? P.numId, ilvl = direct.ilvl ?? P.ilvl ?? 0;
    const lab = numId && numId !== '0' ? label(numId, ilvl) : null;
    if (lab) readPara(kid(lab.level, 'pPr'), P);
    // A list that comes from the style keeps the indent that style sets for itself.
    if (lab && direct.numId === undefined) for (const s of chain(styleId)) readPara(kid(s, 'pPr', 'ind') ? { children: [kid(s, 'pPr', 'ind')] } : null, P);
    Object.assign(P, readPara(pPr, {}));
    const markRun = readRun(kid(pPr, 'rPr'), { ...R });
    const box = el('div'), line = el('div'); box.className = 'p'; line.className = 'l'; box.append(line);
    const rtl = !!P.bidi; box.dir = rtl ? 'rtl' : 'ltr';
    const jc = P.jc || 'start';
    line.style.textAlign = { both: 'justify', distribute: 'justify', center: 'center', right: rtl ? 'left' : 'right', end: 'end', left: rtl ? 'right' : 'left', start: 'start' }[jc] || 'start';
    let first = P.hanging ? -P.hanging : P.firstLine || 0;
    box.style.marginInlineStart = (P.left || 0) + 'pt'; box.style.marginInlineEnd = (P.right || 0) + 'pt';
    line.style.textIndent = first + 'pt';
    const auto = k => P[k + 'Autospacing'] && !['0', 'false'].includes(P[k + 'Autospacing']);
    box.dataset.before = auto('before') ? 14 : tw(P.before); box.dataset.after = auto('after') ? 14 : tw(P.after);
    if (P.contextualSpacing) box.dataset.ctx = styleId || '';
    for (const k of ['keepNext', 'keepLines', 'pageBreakBefore']) if (P[k]) box.dataset[k] = 1;
    if (P.widowControl === false) box.dataset.nowidow = 1;
    if (P.shade) box.dataset.bg = P.shade;
    if (P.borders) for (const side of ['top', 'left', 'bottom', 'right']) { const b = P.borders[side]; if (b) { box.style['border' + side[0].toUpperCase() + side.slice(1)] = `${b.w}pt ${b.s} #${b.c}`; box.style['padding' + side[0].toUpperCase() + side.slice(1)] = b.space + 'pt'; } }
    line.dataset.lineRule = P.lineRule || 'auto'; line.dataset.line = P.line || 240;
    line.dataset.tabs = JSON.stringify((P.tabs || []).map(t => ({ ...t, pos: t.pos - (P.left || 0) })).sort((a, b) => a.pos - b.pos));
    line.dataset.indent = first;
    line.dataset.font = fontKey(markRun.font); line.style.fontSize = (markRun.size || 10) + 'pt';

    if (lab && lab.text) {
      const lr = readRun(kid(lab.level, 'rPr'), { ...markRun }); lr.u = false;
      if (val(kid(lab.level, 'numFmt')) === 'bullet') lr.font = 'Times New Roman';
      const span = el('span'); span.className = 'num'; textSpans(lab.text, lr, span);
      if (first < 0 && lab.suffix === 'tab') span.style.minWidth = -first + 'pt';
      else if (lab.suffix !== 'nothing') span.style.marginInlineEnd = lab.suffix === 'space' ? '0.3em' : '1em';
      line.append(span);
    }

    const walk = async (node, run) => {
      for (const c of node.children) {
        const n = c.localName;
        if (n === 'r') await runNode(c, run);
        else if (n === 'hyperlink') { const id = c.getAttributeNS(RNS, 'id'); await walk(c, { ...run, link: id ? ctx.rels[id] : null }); }
        else if (n === 'fldSimple') { const code = (val(c, 'instr') || '').trim().split(/\s+/)[0]; if (/^(PAGE|NUMPAGES)$/.test(code)) { const s = el('span'); textSpans('0', readRun(kid(c, 'r', 'rPr'), { ...R }), s); s.dataset.field = code; line.append(s); } else await walk(c, run); }
        else if (n === 'ins' || n === 'smartTag' || n === 'moveTo' || n === 'bdo' || n === 'dir') await walk(c, run);
        else if (n === 'sdt') await walk(kid(c, 'sdtContent') || c, run);
        else if (n === 'oMath' || n === 'oMathPara') { skipped.add('equations (kept as plain text)'); textSpans([...c.getElementsByTagName('m:t')].map(t => t.textContent).join(''), { ...R, i: true }, line); }
      }
    };
    const runNode = async (r, extra) => {
      const rPr = kid(r, 'rPr'), x = { ...R };
      for (const s of chain(val(kid(rPr, 'rStyle')))) readRun(kid(s, 'rPr'), x);
      readRun(rPr, x); if (extra.link) x.link = extra.link; if (rtl && x.rtl === undefined) x.rtl = false;
      const out = async c => {
        const n = c.localName, f = ctx.field[ctx.field.length - 1];
        if (n === 'fldChar') {
          const t = val(c, 'fldCharType');
          if (t === 'begin') ctx.field.push({ code: '', live: false });
          else if (t === 'separate' && f) { const code = f.code.trim().split(/\s+/)[0]; if (/^(PAGE|NUMPAGES)$/.test(code)) { const s = el('span'); textSpans('0', x, s); s.dataset.field = code; line.append(s); f.live = true; } }
          else if (t === 'end') ctx.field.pop();
          return;
        }
        if (n === 'instrText') { if (f) f.code += c.textContent; return; }
        if (ctx.field.some(q => q.live) || x.vanish) return;
        if (n === 't') textSpans(c.textContent, x, line);
        else if (n === 'tab') { const s = el('span'); s.className = 'tab'; textSpans('\u00a0', x, s); line.append(s); }
        else if (n === 'br' || n === 'cr') { const type = val(c, 'type'); if (type === 'page') { const s = el('span'); s.className = 'pb'; line.append(s); } else line.append(el('br')); }
        else if (n === 'noBreakHyphen') textSpans('\u2011', x, line);
        else if (n === 'sym') textSpans('•', x, line);
        else if (n === 'footnoteReference' || n === 'endnoteReference') { { usedNotes.push([n === 'footnoteReference' ? 'footnote' : 'endnote', val(c, 'id')]); textSpans(String(usedNotes.length), { ...x, vert: 'superscript' }, line); } }
        else if (n === 'drawing' || n === 'pict' || n === 'object') await drawing(c, x);
        else if (n === 'AlternateContent') for (const g of kids(kid(c, 'Choice') || kid(c, 'Fallback'))) await out(g);
      };
      for (const c of r.children) await out(c);
    };
    const drawing = async d => {
      const boxes = [...d.getElementsByTagNameNS(W, 'txbxContent')];
      const blips = [...d.getElementsByTagName('*')].filter(e => e.localName === 'blip' || e.localName === 'imagedata');
      const ext = [...d.getElementsByTagName('*')].find(e => e.localName === 'extent');
      const vml = [...d.getElementsByTagName('*')].find(e => e.localName === 'shape')?.getAttribute('style') || '';
      for (const b of blips) {
        const id = b.getAttributeNS(RNS, 'embed') || b.getAttributeNS(RNS, 'id'), url = ctx.rels[id] && await image(ctx.rels[id]);
        const wpt = ext && blips.length === 1 ? ext.getAttribute('cx') / 12700 : parseFloat(/width:([\d.]+)pt/.exec(vml)?.[1]) || 0, hpt = ext && blips.length === 1 ? ext.getAttribute('cy') / 12700 : parseFloat(/height:([\d.]+)pt/.exec(vml)?.[1]) || 0;
        if (!url) { skipped.add('pictures in an unsupported format'); continue; }
        const img = el('img'); img.src = url; if (wpt) img.style.width = wpt + 'pt'; if (hpt) img.style.height = hpt + 'pt'; line.append(img);
      }
      for (const t of boxes.slice(0, 1)) { const holder = el('span'); holder.className = 'tbx'; for (const q of await blocks(t, { ...ctx, field: [] })) holder.append(q); line.append(holder); }
      if (!blips.length && !boxes.length && ext) { skipped.add('charts or drawn shapes'); const s = el('span'); s.className = 'missing'; s.style.width = ext.getAttribute('cx') / 12700 + 'pt'; s.style.height = ext.getAttribute('cy') / 12700 + 'pt'; line.append(s); textSpans('[chart or shape not converted]', { ...R, size: 9, color: '808080' }, s); }
    };
    await walk(p, {});
    if (!line.textContent && !line.querySelector('img,br,.missing')) { const s = el('span'); textSpans('\u200b', markRun, s); line.append(s); box.dataset.empty = 1; }
    const sect = kid(pPr, 'sectPr');
    return { box, sect };
  }

  async function table(t, ctx) {
    const tblPr = kid(t, 'tblPr'), styleId = val(kid(tblPr, 'tblStyle')) || (normalTable && val(normalTable, 'styleId'));
    const styleChain = chain(styleId), look = kid(tblPr, 'tblLook'), mask = parseInt(val(look) || '04A0', 16);
    const flag = (name, bit) => val(look, name) !== null && val(look, name) !== '' ? val(look, name) === '1' : !!(mask & bit);
    const use = { firstRow: flag('firstRow', 0x20), lastRow: flag('lastRow', 0x40), firstCol: flag('firstColumn', 0x80), lastCol: flag('lastColumn', 0x100), bands: !flag('noHBand', 0x200) };
    const merged = {}; const margins = { top: 0, left: 5.4, bottom: 0, right: 5.4 };
    const readTbl = pr => { for (const b of kids(kid(pr, 'tblBorders'))) merged[b.localName === 'start' ? 'left' : b.localName === 'end' ? 'right' : b.localName] = border(b); for (const m of kids(kid(pr, 'tblCellMar'))) margins[m.localName === 'start' ? 'left' : m.localName === 'end' ? 'right' : m.localName] = tw(val(m, 'w')); };
    for (const s of styleChain) readTbl(kid(s, 'tblPr')); readTbl(tblPr);
    const conditional = type => styleChain.flatMap(s => kids(s, 'tblStylePr').filter(x => val(x, 'type') === type));
    const grid = kids(kid(t, 'tblGrid'), 'gridCol').map(g => tw(val(g, 'w')));
    const table = el('table'); table.className = 't';
    const rtl = on(kid(tblPr, 'bidiVisual')); table.dir = rtl ? 'rtl' : 'ltr';
    const group = el('colgroup'); for (const w of grid) { const c = el('col'); if (w) c.style.width = w + 'pt'; group.append(c); } table.append(group);
    const total = grid.reduce((a, b) => a + b, 0); if (total) table.style.width = total + 'pt';
    const jc = val(kid(tblPr, 'jc'));
    if (jc === 'center') table.style.margin = '0 auto'; else if (jc === 'right' || jc === 'end') table.style.marginInlineStart = 'auto'; else table.style.marginInlineStart = (tw(val(kid(tblPr, 'tblInd'), 'w')) - (jc ? 0 : 0)) + 'pt';
    const rows = [...t.children].flatMap(c => c.localName === 'tr' ? [c] : c.localName === 'sdt' ? kids(kid(c, 'sdtContent'), 'tr') : []);
    const body = el('tbody'), open = {}; table.append(body);
    for (const [ri, tr] of rows.entries()) {
      const row = el('tr'), trPr = kid(tr, 'trPr'); body.append(row);
      const height = kid(trPr, 'trHeight'); if (height) row.style.height = tw(val(height)) + 'pt';
      if (on(kid(trPr, 'tblHeader'))) row.dataset.header = 1;
      let col = +val(kid(trPr, 'gridBefore')) || 0; if (col) { const td = el('td'); td.colSpan = col; row.append(td); }
      const cells = [...tr.children].flatMap(c => c.localName === 'tc' ? [c] : c.localName === 'sdt' ? kids(kid(c, 'sdtContent'), 'tc') : []);
      for (const [ci, tc] of cells.entries()) {
        const tcPr = kid(tc, 'tcPr'), span = +val(kid(tcPr, 'gridSpan')) || 1, vm = kid(tcPr, 'vMerge');
        if (vm && val(vm) !== 'restart') { if (open[col]) open[col].rowSpan++; col += span; continue; }
        const td = el('td'); td.colSpan = span; row.append(td); if (vm) open[col] = td; else delete open[col];
        const types = [];
        if (use.bands && !(use.firstRow && ri === 0) && !(use.lastRow && ri === rows.length - 1)) types.push((ri - (use.firstRow ? 1 : 0)) % 2 === 0 ? 'band1Horz' : 'band2Horz');
        if (use.firstCol && ci === 0) types.push('firstCol'); if (use.lastCol && ci === cells.length - 1) types.push('lastCol');
        if (use.firstRow && ri === 0) types.push('firstRow'); if (use.lastRow && ri === rows.length - 1) types.push('lastRow');
        const conds = types.flatMap(conditional);
        let shade = null; for (const s of [...styleChain, ...conds]) { const h = kid(s, 'tcPr', 'shd'); if (h) shade = fill(h); }
        const own = kid(tcPr, 'shd'); if (own) shade = fill(own); if (shade) td.dataset.bg = shade;
        const edges = {};
        for (const s of conds) for (const b of kids(kid(s, 'tcPr', 'tcBorders'))) edges[b.localName] = border(b);
        for (const b of kids(kid(tcPr, 'tcBorders'))) edges[b.localName === 'start' ? 'left' : b.localName === 'end' ? 'right' : b.localName] = border(b);
        const down = vm ? rows.length - 1 : ri, pick = (side, inner, outer) => edges[side] !== undefined ? edges[side] : outer ? merged[side] : merged[inner];
        const set = { top: pick('top', 'insideH', ri === 0), bottom: pick('bottom', 'insideH', down === rows.length - 1), left: pick('left', 'insideV', ci === 0), right: pick('right', 'insideV', ci === cells.length - 1) };
        const physical = rtl ? { top: set.top, bottom: set.bottom, right: set.left, left: set.right } : set;
        const pad = { ...margins }; for (const m of kids(kid(tcPr, 'tcMar'))) pad[m.localName === 'start' ? 'left' : m.localName === 'end' ? 'right' : m.localName] = tw(val(m, 'w'));
        // Browsers round thin borders up to a whole pixel, which stretches long tables. The room is kept as
        // padding at the true width and the lines are drawn from this note instead.
        const edge = side => physical[side]?.w || 0;
        if (ri === 0) pad.top += edge('top'); pad.bottom += edge('bottom');
        td.dataset.edges = JSON.stringify(physical);
        td.style.padding = `${pad.top}pt ${pad.right}pt ${pad.bottom}pt ${pad.left}pt`;
        const va = val(kid(tcPr, 'vAlign')); td.style.verticalAlign = va === 'center' ? 'middle' : va === 'bottom' ? 'bottom' : 'top';
        for (const q of await blocks(tc, { ...ctx, table: [...styleChain, ...conds] })) td.append(q);
        col += span;
      }
    }
    return table;
  }

  // Spacing inside cells and boxes is applied here; page flow applies its own.
  async function blocks(node, ctx) {
    const out = [];
    for (const c of node.children) {
      if (c.localName === 'p') { const { box } = await paragraph(c, ctx); box.style.paddingTop = box.style.paddingTop || box.dataset.before + 'pt'; box.style.paddingBottom = box.style.paddingBottom || box.dataset.after + 'pt'; out.push(box); }
      else if (c.localName === 'tbl') out.push(await table(c, ctx));
      else if (c.localName === 'sdt') out.push(...await blocks(kid(c, 'sdtContent') || c, ctx));
      else if (c.localName === 'customXml') out.push(...await blocks(c, ctx));
    }
    return out;
  }

  const ctx = { rels, table: [], field: [] };
  const sections = []; let current = [];
  const flow = async node => {
    for (const c of node.children) {
      if (c.localName === 'p') { const { box, sect } = await paragraph(c, ctx); current.push(box); if (sect) { sections.push({ blocks: current, sect }); current = []; } }
      else if (c.localName === 'tbl') current.push(await table(c, ctx));
      else if (c.localName === 'sdt') await flow(kid(c, 'sdtContent') || c);
      else if (c.localName === 'customXml') await flow(c);
    }
  };
  const body = kid(doc, 'body'); if (!body) throw Error('This Word file is damaged.');
  await flow(body);
  if (usedNotes.length) {
    const rule = el('div', { borderTop: '0.5pt solid #000', width: '144pt', margin: '6pt 0' }); rule.className = 'p'; rule.dataset.before = 6; rule.dataset.after = 2; current.push(rule);
    for (const [k, [kind, id]] of usedNotes.entries()) { const note = kids(kind === 'footnote' ? footnotes : endnotes, kind).find(f => val(f, 'id') === id); if (!note) continue; const list = await blocks(note, ctx); const l = list[0]?.querySelector('.l'); if (l) { const s = el('span'); textSpans(k + 1 + ' ', { ...baseRun, size: 9 }, s); l.prepend(s); } current.push(...list); }
  }
  sections.push({ blocks: current, sect: kid(body, 'sectPr') });

  // Page setup, headers and footers
  const titleEven = on(kid(settings, 'evenAndOddHeaders'));
  let inherited = {};
  const out = [];
  for (const s of sections) {
    const g = (n, a, d) => { const e = kid(s.sect, n); const v = val(e, a); return v === null || v === '' ? d : tw(v); };
    const refs = { ...inherited };
    for (const r of kids(s.sect)) if (/(header|footer)Reference/.test(r.localName)) refs[r.localName.slice(0, 6) + val(r, 'type')] = rels[r.getAttributeNS(RNS, 'id')];
    inherited = refs;
    const part = async name => {
      const target = refs[name]; if (!target) return null;
      const x = await xml(target); if (!x) return null;
      const own = { rels: await relsOf(target), table: [], field: [] };
      return () => blocks(x, own);
    };
    const set = { header: {}, footer: {} };
    for (const kind of ['header', 'footer']) for (const type of ['default', 'first', 'even']) { const make = await part(kind + type); if (make) set[kind][type] = await make(); }
    const colCount = Math.max(1, Math.min(6, +val(kid(s.sect, 'cols'), 'num') || 1));
    const width = g('pgSz', 'w', 612), height = g('pgSz', 'h', 792);
    out.push({
      blocks: s.blocks, width, height, ...set, titlePage: on(kid(s.sect, 'titlePg')), evenOdd: titleEven,
      top: Math.abs(g('pgMar', 'top', 72)), bottom: Math.abs(g('pgMar', 'bottom', 72)), left: g('pgMar', 'left', 72) + g('pgMar', 'gutter', 0), right: g('pgMar', 'right', 72),
      headerAt: g('pgMar', 'header', 36), footerAt: g('pgMar', 'footer', 36), continuous: val(kid(s.sect, 'type')) === 'continuous', cols: colCount, colGap: g('cols', 'space', 36)
    });
  }
  const tabStop = tw(val(kid(settings, 'defaultTabStop'))) || 36;
  return { sections: out, tabStop, skipped: [...skipped], dispose: () => images.forEach(u => u && URL.revokeObjectURL(u)) };
}
