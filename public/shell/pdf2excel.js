// PDF to Excel on the device: ruled and unruled tables, typed values, one sheet per table flow. Nothing is uploaded.
import { placed, segmentsOf, regions, unreadable, typed, white, hasContent } from './pdf2word.js';
import { grids, fill, strokes } from './pdf2word-grid.js';

const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
const esc = s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const median = a => a.sort((x, y) => x - y)[a.length >> 1];
const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });

// A cell becomes a number only when nothing about it would be lost: codes with leading zeros,
// long IDs, dates and phone numbers stay exactly as written.
export function value(raw) {
  const text = raw.trim();
  const m = /^(\()?\s*([-−+])?\s*([$€£¥₹₨]|Rs\.?|PKR|USD|EUR|GBP)?\s*([-−])?\s*(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(\.\d+)?\s*(%)?\s*(\))?$/.exec(text);
  if (!m || !!m[1] !== !!m[8]) return { text };
  const [, paren, sign, money, sign2, whole, decimals = '', percent] = m, digits = whole.replace(/,/g, '');
  if (digits.length + decimals.length > 16 || (digits.length > 1 && digits[0] === '0')) return { text };
  let n = Number(digits + decimals); if (paren || /[-−]/.test((sign || '') + (sign2 || ''))) n = -n;
  const places = decimals ? '.' + '0'.repeat(decimals.length - 1) : '';
  let format = (whole.includes(',') ? '#,##0' : '0') + places;
  if (money) format = `"${money}"#,##0${places}`;
  if (percent) { n = Number((n / 100).toPrecision(15)); format = '0' + places + '%'; }
  if (paren) format = `${format};(${format})`;
  return { n, format };
}

// Column edges of a run of rows: a gap counts when hardly any row writes across it.
function columns(rows) {
  const spans = rows.flatMap(r => r.cells), lo = Math.floor(Math.min(...spans.map(c => c.x))), hi = Math.ceil(Math.max(...spans.map(c => c.end)));
  const cover = new Uint32Array(hi - lo + 1);
  for (const c of spans) for (let x = Math.floor(c.x) - lo; x < Math.ceil(c.end) - lo; x++) cover[x]++;
  const allowed = Math.floor(rows.length * 0.08), cols = [];
  let from = null;
  for (let x = 0; x <= hi - lo; x++) {
    if (cover[x] > allowed) { if (from === null) from = x; }
    else if (from !== null) { cols.push({ x: from + lo, end: x + lo }); from = null; }
  }
  if (from !== null) cols.push({ x: from + lo, end: hi });
  return cols;
}
const overlap = (c, col) => Math.min(c.end, col.end) - Math.max(c.x, col.x);
function place(row, cols) {
  const out = new Array(cols.length).fill('');
  for (const c of row.cells) {
    // A cell belongs to the first column it really reaches into; otherwise to the nearest.
    let k = cols.findIndex(col => overlap(c, col) > Math.min(4, (c.end - c.x) / 2));
    if (k < 0) k = cols.reduce((best, col, i) => Math.abs(col.x - c.x) < Math.abs(cols[best].x - c.x) ? i : best, 0);
    out[k] = out[k] ? out[k] + ' ' + c.str : c.str;
  }
  return out;
}

// Loose text (no ruled lines) -> rows of strings, with the y they came from.
function looseRows(segs) {
  const rows = [];
  for (const s of segs.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - s.y) < Math.max(2, s.size * 0.4)) row.cells.push(s); else rows.push({ y: s.y, size: s.size, cells: [s] });
  }
  rows.forEach(r => r.cells.sort((a, b) => a.x - b.x));
  // Runs of tabular rows share one set of columns; single lines inside a run do not end it.
  const out = []; let i = 0;
  while (i < rows.length) {
    if (rows[i].cells.length < 2) { out.push({ y: rows[i].y, size: rows[i].size, cells: [rows[i].cells[0].str], x: rows[i].cells[0].x }); i++; continue; }
    let end = i;
    for (let j = i + 1; j < rows.length && rows[j].y - rows[j - 1].y < rows[j].size * 3.5; j++) {
      if (rows[j].cells.length > 1) end = j; else if (j - end > 2) break;
    }
    const run = rows.slice(i, end + 1), cols = columns(run.filter(r => r.cells.length > 1));
    for (const r of run) {
      const cells = place(r, cols), last = out[out.length - 1];
      // A wrapped cell: only one later column has text, close under the row it belongs to.
      const k = r.cells.length === 1 ? cells.findIndex(Boolean) : -1;
      if (k > 0 && last?.cols === cols && r.y - last.y < r.size * 1.45 && last.cells[k] && !/^[\d$(€£₨-]/.test(cells[k])) { last.cells[k] += ' ' + cells[k]; last.y = r.y; }
      else out.push({ y: r.y, size: r.size, cells, cols });
    }
    i = end + 1;
  }
  return out;
}

// A ruled table as rows, keeping its merged cells.
function ruledRows(t) {
  const rows = Array.from({ length: t.rows }, (_, r) => ({ y: t.ys[r], cells: new Array(t.cols).fill(''), ruled: true, merges: [] }));
  for (const q of t.cells) {
    const lines = segmentsOf(q.items).sort((a, b) => a.y - b.y || a.x - b.x);
    rows[q.r].cells[q.c] = lines.map(l => l.str).join(' ').trim();
    if (q.cs > 1 || q.rs > 1) rows[q.r].merges.push({ c: q.c, cs: q.cs, rs: q.rs });
  }
  return rows;
}

function sheetXml({ rows, widths }, styleFor) {
  const ref = (r, c) => { let s = ''; for (let n = c + 1; n > 0; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s + (r + 1); };
  const merges = [];
  const body = rows.map((row, r) => {
    const cells = row.cells.map((raw, c) => {
      if (raw === '' && !row.ruled) return '';
      const v = value(raw), s = styleFor(v.format, row.ruled, row.head);
      if (v.format) return `<c r="${ref(r, c)}" s="${s}"><v>${v.n}</v></c>`;
      // Always stored as text, so nothing read from a PDF can run as a formula.
      return v.text ? `<c r="${ref(r, c)}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v.text.slice(0, 32767))}</t></is></c>` : `<c r="${ref(r, c)}" s="${s}"/>`;
    }).join('');
    for (const m of row.merges || []) merges.push(`${ref(r, m.c)}:${ref(r + m.rs - 1, m.c + m.cs - 1)}`);
    return `<row r="${r + 1}">${cells}</row>`;
  }).join('');
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${body}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>`;
}

async function workbook(sheets) {
  const formats = [], styles = ['<xf/>'], seen = new Map();
  const styleFor = (format, ruled, head) => {
    const key = `${format || ''}|${ruled ? 1 : 0}|${head ? 1 : 0}`;
    if (seen.has(key)) return seen.get(key);
    let id = 0; if (format) { let i = formats.indexOf(format); if (i < 0) i = formats.push(format) - 1; id = 164 + i; }
    styles.push(`<xf numFmtId="${id}" fontId="${head ? 1 : 0}" borderId="${ruled ? 1 : 0}" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"${format ? '' : ' wrapText="1"'}/></xf>`);
    seen.set(key, styles.length - 1); return styles.length - 1;
  };
  const zip = new JSZip(), R = 'http://schemas.openxmlformats.org/', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, styleFor)));
  zip.file('[Content_Types].xml', `<Types xmlns="${R}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${R}package/2006/relationships"><Relationship Id="rId1" Type="${R}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<workbook xmlns="${R}spreadsheetml/2006/main" xmlns:r="${R}officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${R}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rIdS" Type="${R}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', `<styleSheet xmlns="${R}spreadsheetml/2006/main">${formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${styles.length}">${styles.join('')}</cellXfs></styleSheet>`);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 }, mimeType: T + 'sheet' });
}

export async function convert(file, stopped, progress = () => {}) {
  const [lib] = await Promise.all([import(PDFJS + 'pdf.min.mjs'), zipLib()]);
  lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const damaged = () => Error('This PDF is too damaged to read. Try Repair PDF first.'), assets = PDFJS.replace('build/', '');
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/' }).promise
    .catch(e => { throw e?.name === 'InvalidPDFException' ? damaged() : e; });
  const pages = []; let ocr = null, unread = 0;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw Error('cancelled');
      progress((n - 1) / doc.numPages * 95);
      const page = await doc.getPage(n).catch(() => { throw damaged(); }), vp = page.getViewport({ scale: 1 }), content = await page.getTextContent();
      if (unreadable(content.items)) content.items = [];
      let items = [], ruled = [];
      if (content.items.some(it => it.str.trim())) {
        const list = await page.getOperatorList(), notes = await page.getAnnotations();
        items = placed(content.items, vp.transform, () => ({}), []).flat.concat(typed(notes, vp));
        for (const g of grids(strokes(list, lib.OPS, vp.transform))) {
          const t = fill(g, items); if (!t) continue;
          items = items.filter(p => !t.used.has(p)); ruled.push({ ...g, ...t });
        }
      } else {
        const big = page.getViewport({ scale: Math.min(2.8, 2600 / Math.max(vp.width, vp.height)) }), c = document.createElement('canvas'); c.width = big.width; c.height = big.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: big }).promise;
        if (white(c)) { if (!(await page.getOperatorList()).fnArray.length && await hasContent(file, n)) throw damaged(); }
        else {
          ocr = ocr || (await import('./pdf2word-ocr.js')).reader();
          const read = await ocr.read(c, big.scale);
          if (read) items = read.items; else unread++;
          if (!read) pages.push({ n, rows: [{ cells: [`Page ${n}: this scanned page could not be read reliably, so nothing was guessed.`] }], cols: [] });
        }
        c.width = c.height = 0;
      }
      page.cleanup();
      if (!items.length && !ruled.length) continue;
      const rows = [], blocks = looseRows(segmentsOf(items));
      // Ruled tables go back between the loose lines at their own height.
      for (const t of ruled.sort((a, b) => a.y - b.y)) {
        const at = blocks.findIndex(b => b.y > t.y), made = ruledRows(t);
        made[0].head = true;
        blocks.splice(at < 0 ? blocks.length : at, 0, { y: t.y, table: made, xs: t.xs });
      }
      for (const b of blocks) if (b.table) rows.push(...b.table); else rows.push(b);
      // The shape of the widest table on the page decides whether the next page continues it.
      const widest = rows.reduce((m, r) => r.cells.length > (m?.cells.length || 1) ? r : m, null);
      pages.push({ n, rows, cols: widest?.cols?.map(c => c.x) || ruled.sort((a, b) => b.cols - a.cols)[0]?.xs || [] });
    }
  } finally { doc.destroy(); ocr?.close(); }
  if (unread && pages.every(p => !p.cols.length && p.rows.every(r => /could not be read/.test(r.cells[0])))) throw Error('No readable text found. These scanned pages are too unclear to turn into a spreadsheet.');
  if (!pages.length) throw Error('This PDF has no text or table to put in a spreadsheet.');

  // Consecutive pages with the same columns are one table: keep them in one sheet, drop repeated headings.
  const sheets = [];
  for (const p of pages) {
    const last = sheets[sheets.length - 1];
    if (last && p.cols.length > 1 && last.cols.length === p.cols.length && p.n === last.to + 1 && last.cols.every((x, i) => Math.abs(x - p.cols[i]) < 12) && last.rows.length + p.rows.length < 1000000) {
      const skip = p.rows.findIndex((r, i) => r.cells.join('\t') !== last.first[i]);
      last.rows.push(...p.rows.slice(Math.max(0, skip))); last.to = p.n;
    } else sheets.push({ from: p.n, to: p.n, cols: p.cols, rows: [...p.rows], first: p.rows.slice(0, 3).map(r => r.cells.join('\t')) });
  }
  for (const s of sheets) {
    s.name = s.from === s.to ? `Page ${s.from}` : `Pages ${s.from}-${s.to}`;
    // The first row of a multi-column block reads as its heading.
    const head = s.rows.findIndex(r => r.cells.filter(Boolean).length > 1); if (head >= 0 && s.rows[head].cells.every(c => !c || !value(c).format)) s.rows[head].head = true;
    const width = [];
    for (const r of s.rows) r.cells.forEach((c, i) => { if (r.cells.length > 1) width[i] = Math.max(width[i] || 8, Math.min(60, c.length + 2)); });
    s.widths = Array.from(width, w => w || 8);
  }
  progress(97);
  return { blob: await workbook(sheets), filename: file.name.replace(/\.pdf$/i, '') + '.xlsx' };
}
