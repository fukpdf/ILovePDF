// PDF to Word on the device: headings, paragraphs, simple tables and pictures.
const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
const esc = s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RTL = /[\u0590-\u08FF\uFB1D-\uFEFF]/;
const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s);
});

// Text items -> lines (same baseline) -> cells (separated by wide gaps).
function linesOf(items) {
  const lines = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    let line = lines.find(l => Math.abs(l.y - y) < size * 0.4);
    if (!line) lines.push((line = { y, size, parts: [] }));
    line.parts.push({ x, w: it.width, str: it.str }); line.size = Math.max(line.size, size);
  }
  lines.sort((a, b) => b.y - a.y);
  for (const l of lines) {
    l.parts.sort((a, b) => a.x - b.x); l.cells = [];
    for (const p of l.parts) {
      const last = l.cells[l.cells.length - 1];
      if (!last || p.x - last.end > l.size * 1.8) l.cells.push({ x: p.x, end: p.x + p.w, str: p.str });
      else { last.str += (p.x - last.end > l.size * 0.15 && !last.str.endsWith(' ') ? ' ' : '') + p.str; last.end = p.x + p.w; }
    }
    if (l.cells.every(c => RTL.test(c.str))) l.cells.reverse();
  }
  return lines;
}
const run = (t, half, bold) => `<w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>${RTL.test(t) ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const para = (t, size, style) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${RTL.test(t) ? '<w:bidi/>' : ''}</w:pPr>${run(t, Math.round(size * 2), !!style)}</w:p>`;
function table(rows) {
  const cols = rows[0].cells.length, width = Math.floor(9000 / cols), edge = s => `<w:${s} w:val="single" w:sz="4" w:color="999999"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(cols)}</w:tblGrid>${rows.map(r => `<w:tr>${r.cells.map(c => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${para(c.str, r.size)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
}
function blocks(lines, body) {
  const out = []; let text = null;
  const flush = () => { if (text) out.push({ y: text.y, xml: para(text.str, text.size) }); text = null; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], n = l.cells.length;
    let end = i; while (n > 1 && lines[end + 1]?.cells.length === n) end++;
    if (end > i) { flush(); out.push({ y: l.y, xml: table(lines.slice(i, end + 1)) }); i = end; continue; }
    const str = l.cells.map(c => c.str).join('    ');
    if (l.size > body * 1.25) { flush(); out.push({ y: l.y, xml: para(str, l.size, l.size > body * 1.7 ? 'Heading1' : 'Heading2') }); continue; }
    const joins = text && Math.abs(text.size - l.size) < 1 && text.last - l.y < l.size * 1.75 && !/^([•\-*]|\d+[.)])\s/.test(str);
    if (joins) { text.str += ' ' + str; text.last = l.y; } else { flush(); text = { str, size: l.size, y: l.y, last: l.y }; }
  }
  flush(); return out;
}

async function jpegOf(source, w, h) {
  const k = Math.min(1, 1800 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(source, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}
// Follows the drawing commands to find each picture and where it sits on the page.
async function pictures(page, OPS) {
  const list = await page.getOperatorList(), found = [], stack = []; let m = [1, 0, 0, 1, 0, 0];
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i], a = list.argsArray[i];
    if (fn === OPS.save) stack.push(m); else if (fn === OPS.restore) m = stack.pop() || m;
    else if (fn === OPS.transform) m = [m[0] * a[0] + m[2] * a[1], m[1] * a[0] + m[3] * a[1], m[0] * a[2] + m[2] * a[3], m[1] * a[2] + m[3] * a[3], m[0] * a[4] + m[2] * a[5] + m[4], m[1] * a[4] + m[3] * a[5] + m[5]];
    else if (fn === OPS.paintImageXObject) {
      const store = String(a[0]).startsWith('g_') ? page.commonObjs : page.objs;
      const img = await new Promise(res => store.get(a[0], res)), w = Math.abs(m[0]), h = Math.abs(m[3]);
      if (!img || w < 20 || h < 20) continue;
      let source = img.bitmap;
      if (!source && img.data) {
        const rgba = new Uint8ClampedArray(img.width * img.height * 4), ch = img.data.length / (img.width * img.height);
        if (ch !== 3 && ch !== 4) continue;
        for (let p = 0; p < img.width * img.height; p++) { rgba.set(img.data.subarray(p * ch, p * ch + 3), p * 4); rgba[p * 4 + 3] = 255; }
        source = await createImageBitmap(new ImageData(rgba, img.width, img.height));
      }
      if (source) found.push({ y: m[5] + h, w, h, blob: await jpegOf(source, source.width, source.height) });
    }
  }
  return found;
}

export async function convert(file, stopped, progress = () => {}) {
  const [lib] = await Promise.all([import(PDFJS + 'pdf.min.mjs'), zipLib()]);
  lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const zip = new JSZip(), rels = []; let xml = '', count = 0, scanned = 0;
  const picture = ({ blob, w, h }) => {
    const id = ++count, k = Math.min(1, 450 / w), cx = Math.round(w * k * 12700), cy = Math.round(h * k * 12700);
    zip.file(`word/media/i${id}.jpg`, blob);
    rels.push(`<Relationship Id="rId${id + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/i${id}.jpg"/>`);
    return `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="i${id}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${id + 1}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw Error('cancelled');
      progress((n - 1) / doc.numPages * 100);
      const page = await doc.getPage(n), lines = linesOf((await page.getTextContent()).items);
      if (n > 1) xml += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      if (!lines.length) {
        // A scanned page has no text: keep it as a picture so nothing is lost.
        const base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(2, 2000 / Math.max(base.width, base.height)) });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        xml += picture({ blob: await jpegOf(c, c.width, c.height), w: base.width, h: base.height }); scanned++; continue;
      }
      // Body size is the size that carries the most characters.
      const tally = {}; lines.forEach(l => { const s = Math.round(l.size); tally[s] = (tally[s] || 0) + l.cells.reduce((t, c) => t + c.str.length, 0); });
      const body = Number(Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]);
      const items = blocks(lines, body).concat((await pictures(page, lib.OPS)).map(p => ({ y: p.y, xml: picture(p) })));
      xml += items.sort((a, b) => b.y - a.y).map(b => b.xml).join(''); page.cleanup();
    }
  } finally { doc.destroy(); }
  const W = 'http://schemas.openxmlformats.org/', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const style = (id, name, size) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  zip.file('[Content_Types].xml', `${head}<Types xmlns="${W}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `${head}<Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`);
  zip.file('word/styles.xml', `${head}<w:styles xmlns:w="${W}wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Heading1', 'heading 1', 36)}${style('Heading2', 'heading 2', 28)}</w:styles>`);
  zip.file('word/document.xml', `${head}<w:document xmlns:w="${W}wordprocessingml/2006/main" xmlns:r="${W}officeDocument/2006/relationships" xmlns:wp="${W}drawingml/2006/wordprocessingDrawing" xmlns:a="${W}drawingml/2006/main" xmlns:pic="${W}drawingml/2006/picture"><w:body>${xml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { blob, filename: file.name.replace(/\.pdf$/i, '') + '.docx', scanned };
}
