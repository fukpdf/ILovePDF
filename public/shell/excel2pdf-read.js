import { shift } from './excel2pdf-calc.js';
// XLSX -> sheets with styles, sizes, page setup and drawings. Sizes are in points.
export const kids = (e, n) => e ? [...e.children].filter(c => !n || c.localName === n) : [];
export const kid = (e, ...path) => path.reduce((x, n) => x && [...x.children].find(c => c.localName === n), e);
export const all = (e, n) => e ? [...e.getElementsByTagNameNS('*', n)] : [];
const at = (e, n) => e?.getAttribute(n) ?? null;
const rid = (e, n = 'id') => e?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', n);
const on = (e, n) => /^(1|true)$/.test(at(e, n));
const yes = e => !!e && !['0', 'false', 'none'].includes(at(e, 'val'));
export const colNumber = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
export function range(ref) {
  const m = /^\$?([A-Z]*)\$?(\d*)(?::\$?([A-Z]*)\$?(\d*))?$/.exec(ref || ''); if (!m) return null;
  const c1 = m[1] ? colNumber(m[1]) : 1, r1 = +m[2] || 1;
  return { r1, c1, r2: m[4] === undefined ? r1 : +m[4] || Infinity, c2: m[3] === undefined ? c1 : colNumber(m[3]) || Infinity };
}
const INDEXED = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');
export const tint = (hex, t) => !t ? hex : [0, 2, 4].map(i => { const v = parseInt(hex.substr(i, 2), 16); return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0'); }).join('');
const PAPER = { 1: [612, 792], 3: [792, 1224], 5: [612, 1008], 8: [842, 1191], 9: [595, 842], 11: [420, 595], 13: [516, 729] };

export async function readXlsx(buffer) {
  let zip; try { zip = await window.JSZip.loadAsync(buffer); } catch { throw Error('This is not a valid Excel file, or it is damaged.'); }
  const xml = async p => { const f = zip.file(p); if (!f) return null; const d = new DOMParser().parseFromString(await f.async('string'), 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw Error('This Excel file is damaged.'); return d.documentElement; };
  const resolve = (from, t) => { const out = t.startsWith('/') ? [] : from.split('/').slice(0, -1); for (const s of t.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return out.join('/'); };
  const rels = async part => { const map = {}; for (const r of kids(await xml(part.replace(/([^/]*)$/, '_rels/$1.rels')))) map[at(r, 'Id')] = { type: at(r, 'Type').split('/').pop(), path: at(r, 'TargetMode') === 'External' ? at(r, 'Target') : resolve(part, at(r, 'Target')) }; return map; };
  const book = await xml('xl/workbook.xml'); if (!book) throw Error('This is not an Excel workbook.');
  const bookRels = await rels('xl/workbook.xml'), skipped = new Set();

  const theme = await xml('xl/theme/theme1.xml');
  const scheme = kids(all(theme, 'clrScheme')[0]).map(e => at(e.firstElementChild, 'lastClr') || at(e.firstElementChild, 'val'));
  // Cell colours number the theme as light 1, dark 1, light 2, dark 2.
  const themed = scheme.length ? [scheme[1], scheme[0], scheme[3], scheme[2], ...scheme.slice(4)] : ['FFFFFF', '000000', 'EEECE1', '1F497D', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];
  const colour = e => {
    if (!e) return null;
    const hex = at(e, 'rgb')?.slice(-6) || (at(e, 'theme') !== null ? themed[+at(e, 'theme')] : at(e, 'indexed') !== null ? INDEXED[+at(e, 'indexed')] : null);
    return hex ? '#' + tint(hex, +at(e, 'tint')) : null;
  };
  const font = e => ({
    name: at(kid(e, 'name') || kid(e, 'rFont'), 'val') || 'Calibri', size: +at(kid(e, 'sz'), 'val') || 11, color: colour(kid(e, 'color')),
    b: yes(kid(e, 'b')), i: yes(kid(e, 'i')), u: yes(kid(e, 'u')), s: yes(kid(e, 'strike'))
  });
  const fill = e => { const p = kid(e, 'patternFill'); if (p) { const t = at(p, 'patternType'); if (!t || t === 'none') return null; if (t === 'solid') return colour(kid(p, 'fgColor')) || colour(kid(p, 'bgColor'));
    // a pattern is shown as the mix of its two colours
    const share = { gray0625: 0.06, gray125: 0.125, lightGray: 0.25, mediumGray: 0.5, darkGray: 0.75 }[t] ?? (t.startsWith('dark') ? 0.5 : 0.25), fg = colour(kid(p, 'fgColor')) || '#000000', bg = colour(kid(p, 'bgColor')) || '#FFFFFF';
    return '#' + [1, 3, 5].map(i => Math.round(parseInt(fg.substr(i, 2), 16) * share + parseInt(bg.substr(i, 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join(''); } return colour(kid(e, 'gradientFill', 'stop', 'color')); };
  const WIDTH = { hair: 0.25, thin: 0.5, medium: 1.25, thick: 2, double: 0.5 };
  const border = e => {
    const out = {};
    for (const side of ['left', 'right', 'top', 'bottom']) { const b = kid(e, side) || kid(e, { left: 'start', right: 'end' }[side] || side), s = at(b, 'style'); if (s) out[side] = { w: WIDTH[s] || (s.startsWith('medium') ? 1.25 : 0.5), dash: /dash/i.test(s) ? 'dashed' : s === 'dotted' ? 'dotted' : 'solid', double: s === 'double', c: colour(kid(b, 'color')) || '#000000' }; }
    const d = kid(e, 'diagonal'), style = at(d, 'style');
    if (style) out.diagonal = { w: WIDTH[style] || 0.5, c: colour(kid(d, 'color')) || '#000000', up: on(e, 'diagonalUp'), down: on(e, 'diagonalDown') };
    return out;
  };
  const styles = await xml('xl/styles.xml');
  const fonts = kids(kid(styles, 'fonts')).map(font), fills = kids(kid(styles, 'fills')).map(fill), borders = kids(kid(styles, 'borders')).map(border);
  const formats = Object.fromEntries(kids(kid(styles, 'numFmts')).map(f => [at(f, 'numFmtId'), at(f, 'formatCode')]));
  const xfs = kids(kid(styles, 'cellXfs')).map(x => {
    const a = kid(x, 'alignment'), id = +at(x, 'numFmtId') || 0;
    return { font: fonts[+at(x, 'fontId') || 0] || font(null), fill: fills[+at(x, 'fillId') || 0], border: borders[+at(x, 'borderId') || 0] || {}, fmt: formats[id] ?? id,
      h: at(a, 'horizontal'), v: at(a, 'vertical'), wrap: on(a, 'wrapText') || /justify|distributed/.test(at(a, 'horizontal') + at(a, 'vertical')), shrink: on(a, 'shrinkToFit'), indent: +at(a, 'indent') || 0, rot: +at(a, 'textRotation') || 0, order: +at(a, 'readingOrder') || 0 };
  });
  if (!xfs.length) xfs.push({ font: font(null), border: {}, fmt: 0, indent: 0, rot: 0 });
  const dxfs = kids(kid(styles, 'dxfs')).map(d => ({ fill: kid(d, 'fill') && (colour(kid(d, 'fill', 'patternFill', 'bgColor')) || fill(kid(d, 'fill'))), color: colour(kid(d, 'font', 'color')), b: yes(kid(d, 'font', 'b')), i: yes(kid(d, 'font', 'i')) }));

  const runs = si => kids(si, 'r').length ? kids(si, 'r').map(r => ({ t: kid(r, 't')?.textContent || '', font: kid(r, 'rPr') && font(kid(r, 'rPr')) })) : [{ t: kid(si, 't')?.textContent || '' }];
  const shared = kids(await xml('xl/sharedStrings.xml'), 'si').map(runs);

  const names = kids(kid(book, 'definedNames'));
  const sheets = [], others = [];
  for (const [index, s] of kids(kid(book, 'sheets')).entries()) {
    const hidden = at(s, 'state') && at(s, 'state') !== 'visible';
    if (hidden) skipped.add('hidden sheets');
    const rel = bookRels[rid(s)]; if (rel?.type !== 'worksheet') { skipped.add('chart-only sheets'); continue; }
    const root = await xml(rel.path), sheetRels = await rels(rel.path), view = kid(root, 'sheetViews', 'sheetView'), format = kid(root, 'sheetFormatPr');
    const px = w => Math.trunc(w * 7 + (w ? 0.5 : 0)) * 0.75;
    const sheet = { name: at(s, 'name'), index, rtl: on(view, 'rightToLeft'), cells: new Map(), rows: new Map(), cols: [], merges: [], drawings: [], tables: [], rules: [],
      defaultWidth: px(+at(format, 'defaultColWidth') || (+at(format, 'baseColWidth') || 8) + 0.71), defaultHeight: +at(format, 'defaultRowHeight') || 15 };
    for (const c of kids(kid(root, 'cols'))) sheet.cols.push({ min: +at(c, 'min'), max: +at(c, 'max'), width: at(c, 'width') === null ? null : px(+at(c, 'width')), hidden: on(c, 'hidden'), xf: +at(c, 'style') || 0 });
    let r = 0; const masters = new Map(); sheet.maxRow = sheet.maxCol = 0;
    for (const row of kids(kid(root, 'sheetData'))) {
      r = +at(row, 'r') || r + 1;
      sheet.rows.set(r, { height: at(row, 'ht') !== null ? +at(row, 'ht') : null, custom: on(row, 'customHeight'), hidden: on(row, 'hidden') });
      let c = 0;
      for (const cell of kids(row, 'c')) {
        const ref = /^([A-Z]+)/.exec(at(cell, 'r') || ''); c = ref ? colNumber(ref[1]) : c + 1;
        const t = at(cell, 't') || 'n', v = kid(cell, 'v')?.textContent, xf = +at(cell, 's') || 0;
        let value = null, rich = null;
        if (t === 's') rich = shared[+v]; else if (t === 'inlineStr') rich = runs(kid(cell, 'is')); else if (v !== undefined && v !== '') value = t === 'n' ? +v : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t === 'd' ? (Date.parse(v) - Date.UTC(1899, 11, 30)) / 864e5 : v;
        if (rich) value = rich.map(x => x.t).join('');
        const made = { r, c, value, rich: rich?.length > 1 || rich?.[0]?.font ? rich : null, xf: xfs[xf] ? xf : 0, type: t };
        const f = kid(cell, 'f');
        if (f) {
          let formula = f.textContent;
          if (at(f, 't') === 'shared') { const si = at(f, 'si'); if (formula) masters.set(si, { formula, r, c }); else { const m = masters.get(si); if (m) formula = shift(m.formula, r - m.r, c - m.c); } }
          if (formula && !v && t !== 'str' && !rich) { made.formula = formula; made.pending = true; made.value = null; }
        }
        sheet.maxRow = Math.max(sheet.maxRow, r); sheet.maxCol = Math.max(sheet.maxCol, c);
        sheet.cells.set(r + ':' + c, made);
      }
    }
    sheet.merges = kids(kid(root, 'mergeCells')).map(m => range(at(m, 'ref'))).filter(Boolean);
    for (const link of kids(kid(root, 'hyperlinks'))) { const cell = sheet.cells.get((g => g && g.r1 + ':' + g.c1)(range(at(link, 'ref')))), url = sheetRels[rid(link)]?.path; if (cell && /^(https?:|mailto:)/i.test(url || '')) cell.link = url; }
    for (const cf of kids(root, 'conditionalFormatting')) for (const rule of kids(cf, 'cfRule')) {
      const type = at(rule, 'type'), areas = at(cf, 'sqref').split(' ').map(range).filter(Boolean);
      const base = { type, areas, priority: +at(rule, 'priority'), op: at(rule, 'operator'), text: at(rule, 'text'), args: kids(rule, 'formula').map(f => f.textContent), style: dxfs[+at(rule, 'dxfId')] };
      if (/^(cellIs|containsText|notContainsText|beginsWith|endsWith|containsBlanks|notContainsBlanks|containsErrors|notContainsErrors|expression|duplicateValues|uniqueValues)$/.test(type)) sheet.rules.push(base);
      else if (type === 'top10') sheet.rules.push({ ...base, rank: +at(rule, 'rank') || 10, percent: on(rule, 'percent'), bottom: on(rule, 'bottom') });
      else if (type === 'aboveAverage') sheet.rules.push({ ...base, below: at(rule, 'aboveAverage') === '0', equal: on(rule, 'equalAverage') });
      else if (type === 'colorScale') sheet.rules.push({ ...base, colors: kids(kid(rule, 'colorScale'), 'color').map(colour) });
      else if (type === 'dataBar') sheet.rules.push({ ...base, color: colour(kid(rule, 'dataBar', 'color')) || '#638EC6' });
      else if (type === 'iconSet') { const set = kid(rule, 'iconSet'); sheet.rules.push({ ...base, set: at(set, 'iconSet') || '3TrafficLights1', reverse: on(set, 'reverse'), steps: kids(set, 'cfvo').map(v => ({ type: at(v, 'type'), val: +at(v, 'val') })) }); }
      else skipped.add('some conditional formatting');
    }
    // Excel "tables" carry their look in a named style, not in the cells.
    for (const t of Object.values(sheetRels).filter(x => x.type === 'table')) {
      const e = await xml(t.path), info = kid(e, 'tableStyleInfo'), m = /(Light|Medium|Dark)(\d+)/.exec(at(info, 'name') || '');
      if (!m) continue;
      const k = (+m[2] - 1) % 7, base = k ? themed[3 + k] : '808080';
      sheet.tables.push({ area: range(at(e, 'ref')), header: at(e, 'headerRowCount') !== '0', stripes: on(info, 'showRowStripes'), headFill: m[1] === 'Light' ? null : '#' + base, band: '#' + tint(base, 0.8), line: '#' + tint(base, 0.4) });
    }
    const setup = kid(root, 'pageSetup'), margins = kid(root, 'pageMargins'), options = kid(root, 'printOptions'), hf = kid(root, 'headerFooter');
    const inch = (n, d) => (at(margins, n) === null ? d : +at(margins, n)) * 72;
    let [width, height] = PAPER[+at(setup, 'paperSize')] || PAPER[9];
    if (at(setup, 'orientation') === 'landscape') [width, height] = [height, width];
    sheet.page = {
      width, height, left: inch('left', 0.7), right: inch('right', 0.7), top: inch('top', 0.75), bottom: inch('bottom', 0.75), headerAt: inch('header', 0.3), footerAt: inch('footer', 0.3),
      scale: (+at(setup, 'scale') || 100) / 100, fit: at(kid(root, 'sheetPr', 'pageSetUpPr'), 'fitToPage') === '1', fitW: at(setup, 'fitToWidth') === null ? 1 : +at(setup, 'fitToWidth'), fitH: at(setup, 'fitToHeight') === null ? 1 : +at(setup, 'fitToHeight'),
      grid: on(options, 'gridLines'), centerX: on(options, 'horizontalCentered'), centerY: on(options, 'verticalCentered'), overFirst: at(setup, 'pageOrder') === 'overThenDown',
      rowBreaks: kids(kid(root, 'rowBreaks')).map(b => +at(b, 'id')), colBreaks: kids(kid(root, 'colBreaks')).map(b => +at(b, 'id')),
      differentFirst: on(hf, 'differentFirst'), differentEven: on(hf, 'differentOddEven'), hf: Object.fromEntries(kids(hf).map(e => [e.localName, e.textContent]))
    };
    const defined = n => names.filter(d => at(d, 'name') === n && +at(d, 'localSheetId') === index).flatMap(d => d.textContent.split(',')).map(x => x.slice(x.lastIndexOf('!') + 1));
    sheet.areas = defined('_xlnm.Print_Area').map(range).filter(Boolean);
    for (const t of defined('_xlnm.Print_Titles')) { let m = /^\$?(\d+):\$?(\d+)$/.exec(t); if (m) sheet.titleRows = [+m[1], +m[2]]; m = /^\$?([A-Z]+):\$?([A-Z]+)$/.exec(t); if (m) sheet.titleCols = [colNumber(m[1]), colNumber(m[2])]; }

    for (const d of Object.values(sheetRels).filter(x => x.type === 'drawing')) {
      const drawRels = await rels(d.path);
      for (let a of kids(await xml(d.path))) {
        if (a.localName === 'AlternateContent') a = kid(a, 'Fallback')?.firstElementChild || a;
        const mark = m => m && { c: +kid(m, 'col').textContent + 1, dx: +kid(m, 'colOff').textContent / 12700, r: +kid(m, 'row').textContent + 1, dy: +kid(m, 'rowOff').textContent / 12700 };
        const ext = kid(a, 'ext'), pos = kid(a, 'pos'), obj = { from: mark(kid(a, 'from')), to: mark(kid(a, 'to')), w: ext ? +at(ext, 'cx') / 12700 : 0, h: ext ? +at(ext, 'cy') / 12700 : 0, x: pos ? +at(pos, 'x') / 12700 : 0, y: pos ? +at(pos, 'y') / 12700 : 0 };
        const blip = all(a, 'blip')[0], chart = all(a, 'chart')[0], pic = kid(a, 'pic'), shape = kid(a, 'sp');
        if (pic && blip) {
          const path = drawRels[rid(blip, 'embed')]?.path, type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[path?.split('.').pop().toLowerCase()];
          if (!type || !zip.file(path)) { skipped.add('pictures in an unsupported format'); continue; }
          sheet.drawings.push({ ...obj, image: new Blob([await zip.file(path).async('uint8array')], { type }) });
        } else if (chart && drawRels[rid(chart)]) sheet.drawings.push({ ...obj, chart: await xml(drawRels[rid(chart)].path) });
        else if (shape && all(shape, 't').length) sheet.drawings.push({ ...obj, box: all(shape, 'p').map(p => all(p, 't').map(t => t.textContent).join('')).join('\n'), size: +at(all(shape, 'rPr')[0], 'sz') / 100 || 11 });
        else skipped.add('drawn shapes');
      }
    }
    (hidden ? others : sheets).push(sheet);
  }
  const defined = new Map();
  for (const d of names) { const text = d.textContent, i = text.lastIndexOf('!'), g = i > 0 && range(text.slice(i + 1)); if (g && !at(d, 'name').startsWith('_xlnm')) { const sheet = text.slice(0, i).replace(/^'|'$/g, ''); defined.set(at(d, 'name').toLowerCase(), g.r1 === g.r2 && g.c1 === g.c2 ? { sheet, row: g.r1, col: g.c1 } : { sheet, from: { row: g.r1, col: g.c1 }, to: { row: g.r2, col: g.c2 } }); } }
  return { sheets, others, names: defined, xfs, themed, skipped, date1904: at(kid(book, 'workbookPr'), 'date1904') === '1' };
}
