// PDF to PowerPoint on the device: one slide per page. Graphics stay where they are as the
// slide's picture; the text is lifted off it into editable text boxes at the same places.
import { placed, segmentsOf, unreadable, typed } from './pdf2word.js';
import { colours, paint } from './pdf2word-grid.js';

const PDFJS = '/vendor/pdfjs-dist@4.10.38/build/';
const RTL = /[\u0590-\u08FF\uFB1D-\uFEFF]/;
const JUNK = /[\u0000-\u0008\u000B-\u001F\uE000-\uF8FF\uFFF0-\uFFFF]/g;
const esc = s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMU = 12700;
const emu = v => Math.round(v * EMU);

// Runs the page's drawing with or without its letters.
async function draw(page, viewport, canvas, letters) {
  const g = canvas.getContext('2d', { willReadFrequently: true }), proto = CanvasRenderingContext2D.prototype, fill = proto.fillText, stroke = proto.strokeText;
  if (!letters) proto.fillText = proto.strokeText = () => {};
  try { await page.render({ canvasContext: g, viewport, background: '#fff' }).promise; } finally { proto.fillText = fill; proto.strokeText = stroke; }
  return g.getImageData(0, 0, canvas.width, canvas.height);
}
const white = d => { for (let i = 0; i < d.length; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return false; return true; };
const same = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++; return n < 5; };
const blob = (canvas, type) => new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(Error('This device ran out of memory while drawing a page.')), type, 0.88));

// Lines that sit under each other with the same edge, size and spacing become one text box.
function boxes(segments) {
  const out = [];
  for (const s of [...segments].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const box = s.end - s.x > s.size * 9 && out.find(b => {
      const last = b.lines[b.lines.length - 1], step = s.y - last.y;
      return last.end - last.x > last.size * 9 && b.rtl === s.rtl && Math.abs(last.size - s.size) < s.size * 0.12 && step > s.size * 0.8 && step < s.size * 1.9 && Math.abs(s.rtl ? last.end - s.end : last.x - s.x) < s.size * 0.6 && (!b.step || Math.abs(step - b.step) < s.size * 0.25);
    });
    if (box) { box.step = box.step || s.y - box.lines[box.lines.length - 1].y; box.lines.push(s); }
    else out.push({ lines: [s], rtl: s.rtl, step: 0 });
  }
  return out;
}

const run = (r, size) => {
  const font = r.f || 'Calibri';
  return `<a:r><a:rPr lang="en-US" sz="${Math.max(100, Math.round(size * 100))}" b="${r.b ? 1 : 0}" i="${r.i ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${r.c || '000000'}"/></a:solidFill><a:latin typeface="${esc(font)}"/><a:cs typeface="${RTL.test(r.t) ? 'Arial' : esc(font)}"/>${r.url ? `<a:hlinkClick r:id="${r.url}"/>` : ''}</a:rPr><a:t>${esc(r.t)}</a:t></a:r>`;
};
const shape = (id, x, y, w, h, body, rot = 0) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm${rot ? ` rot="${Math.round(((rot % 360) + 360) % 360 * 60000)}"` : ''}><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${Math.max(1, emu(w))}" cy="${Math.max(1, emu(h))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>`;

export async function convert(file, stopped = () => false, progress = () => {}) {
  const lib = await import(PDFJS + 'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  if (!window.JSZip) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = () => rej(Error('A converter file could not be loaded. Check your connection once and try again.')); document.head.append(s); });
  const assets = PDFJS.replace('build/', ''), options = { isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/' };
  const damaged = () => Error('This PDF is too damaged to read. Try Repair PDF first.');
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), ...options }).promise.catch(e => { throw e?.name === 'InvalidPDFException' ? damaged() : e; });
  const zip = new window.JSZip(), slides = [];
  let size = null, real, pictured = 0, unread = 0;
  const canvas = document.createElement('canvas');
  try {
    if (doc.numPages > 1000) throw Error('This PDF has more than 1000 pages. Split it first.');
    for (let n = 1; n <= doc.numPages; n++) {
      if (stopped()) throw new DOMException('Cancelled', 'AbortError');
      progress((n - 1) / doc.numPages * 95);
      const page = await doc.getPage(n).catch(() => { throw damaged(); }), vp = page.getViewport({ scale: 1 });
      // PowerPoint slides are between 1 and 56 inches; every page is fitted onto the first page's size.
      if (!size) { const k = Math.min(1, 4032 / Math.max(vp.width, vp.height)) * Math.max(1, 72 / Math.min(vp.width, vp.height)); size = { w: vp.width * k, h: vp.height * k }; }
      const k = Math.min(size.w / vp.width, size.h / vp.height), dx = (size.w - vp.width * k) / 2, dy = (size.h - vp.height * k) / 2;

      let content = await page.getTextContent(), from = page;
      // Urdu and Arabic are read from a copy that keeps their real letters, as in PDF to Word.
      if (content.items.some(it => RTL.test(it.str) || /[\u0000-\u0008\u000E-\u001F]/.test(it.str))) {
        if (real === undefined) real = await import('./pdf2word-text.js').then(async m => m.textCopy(await file.arrayBuffer())).then(b => b && lib.getDocument({ data: b, ...options }).promise).catch(() => null);
        if (real) {
          const other = await real.getPage(n), copied = await other.getTextContent({ disableNormalization: true });
          if ((await import('./pdf2word-text.js')).flipped(content, copied)) content = await page.getTextContent({ disableNormalization: true });
          else { from = other; content = copied; await from.getOperatorList(); }
        } else content = await page.getTextContent({ disableNormalization: true });
        content.items.forEach(it => { it.str = it.str.replace(/\u200B/g, ''); });
      }
      const all = content.items.map(it => it.str).join('');
      // A text layer that does not spell the words is worse than none: such a page stays a picture.
      const broken = unreadable(content.items) || (RTL.test(all) && (all.match(JUNK) || []).length > all.replace(/\s/g, '').length * 0.03);
      if (broken) { content.items = []; unread++; }

      // Text off the picture, unless it is the invisible layer of a searchable scan.
      const scale = Math.min(2.2, 2200 / Math.max(vp.width, vp.height)), view = page.getViewport({ scale });
      canvas.width = Math.ceil(view.width); canvas.height = Math.ceil(view.height);
      let flat = [], turned = [], keep = true, picture = null, full = null;
      let bare = await draw(page, view, canvas, false);
      const notes = await page.getAnnotations();
      const links = notes.filter(a => a.subtype === 'Link' && /^(https?:|mailto:)/i.test(a.url || '')).map(a => { const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect); return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), url: a.url }; });
      if (content.items.some(it => it.str.trim())) {
        full = await draw(page, view, canvas, true);
        if (same(full.data, bare.data)) {
          // Either nothing visible was written, or this font is drawn as shapes: the picture already has it.
          keep = false; bare = full; if (!white(full.data)) pictured++;
        } else canvas.getContext('2d').putImageData(bare, 0, 0);
      }
      // Does drawing the letters change anything where this piece of text is?
      const shows = p => {
        const x0 = Math.max(0, Math.floor(p.x * scale)), x1 = Math.min(canvas.width, Math.ceil((p.x + p.w) * scale)), y0 = Math.max(0, Math.floor((p.y - p.size * 0.9) * scale)), y1 = Math.min(canvas.height, Math.ceil((p.y + p.size * 0.35) * scale));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * canvas.width + x) * 4; if (Math.abs(full.data[i] - bare.data[i]) + Math.abs(full.data[i + 1] - bare.data[i + 1]) + Math.abs(full.data[i + 2] - bare.data[i + 2]) > 60) return true; }
        return false;
      };
      if (keep) {
        const list = await page.getOperatorList();
        const fonts = id => {
          const f = from.commonObjs.has(id) ? from.commonObjs.get(id) : null, name = (f?.name || '').replace(/^[A-Z]{6}\+/, '');
          const family = /arial|helvetica|liberationsans|arimo/i.test(name) ? 'Arial' : /times|liberationserif|tinos/i.test(name) ? 'Times New Roman' : /courier|mono/i.test(name) ? 'Courier New' : /calibri|carlito/i.test(name) ? 'Calibri' : /cambria|caladea/i.test(name) ? 'Cambria' : /georgia/i.test(name) ? 'Georgia' : /verdana|dejavusans/i.test(name) ? 'Verdana' : content.styles[id]?.fontFamily === 'serif' ? 'Times New Roman' : 'Calibri';
          return { f: family, b: !!f?.bold || /bold|black|heavy|demi/i.test(name), i: !!f?.italic || /italic|oblique/i.test(name) };
        };
        ({ flat, turned } = placed(content.items, vp.transform, fonts, links));
        if (full) flat = flat.filter(shows);
        flat.push(...typed(notes, vp));
        const shown = colours(list, lib.OPS, vp.transform);
        flat = paint(flat, shown);
        // sideways text is matched to its colour by its words
        for (const t of turned) { const hit = shown.find(s => s.s && t.str.includes(s.s)); if (hit) t.c = hit.c.slice(1).toUpperCase(); }
        // white lettering on a dark ground keeps its colour, read back from the drawn page
        for (const p of flat) if (!p.c) { const at = (Math.round((p.y - p.size * 0.3) * scale) * canvas.width + Math.round((p.x + 1) * scale)) * 4, d = bare.data; if (d[at] * 0.3 + d[at + 1] * 0.6 + d[at + 2] * 0.1 < 100) p.c = 'FFFFFF'; }
      }
      if (!white(bare.data)) {
        const png = await blob(canvas, 'image/png'), jpg = png.size > 150000 ? await blob(canvas, 'image/jpeg') : null;
        picture = jpg && jpg.size < png.size * 0.7 ? { data: jpg, ext: 'jpeg' } : { data: png, ext: 'png' };
      }

      const urls = [];
      const link = url => { let i = urls.indexOf(url); if (i < 0) i = urls.push(url) - 1; return 'link' + i; };
      let id = 2, tree = '';
      if (picture) {
        zip.file(`ppt/media/page${n}.${picture.ext}`, picture.data, { compression: 'STORE' });
        tree += `<p:pic><p:nvPicPr><p:cNvPr id="${id++}" name="Page ${n} graphics" descr="Graphics of page ${n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="img"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${emu(dx)}" y="${emu(dy)}"/><a:ext cx="${emu(vp.width * k)}" cy="${emu(vp.height * k)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
      }
      for (const box of boxes(segmentsOf(flat))) {
        const first = box.lines[0], em = first.size, count = box.lines.length, step = count > 1 ? (box.lines[count - 1].y - first.y) / (count - 1) : em * 1.2;
        const left = Math.min(...box.lines.map(l => l.x)), right = Math.max(...box.lines.map(l => l.end));
        const paragraphs = box.lines.map(l => `<a:p><a:pPr${box.rtl ? ' rtl="1" algn="r"' : ''}><a:lnSpc><a:spcPts val="${Math.round(step * k * 100)}"/></a:lnSpc><a:buNone/></a:pPr>${l.runs.map(r => run({ ...r, url: r.u && link(r.u) }, l.size * k)).join('')}</a:p>`).join('');
        // with exact line spacing the first baseline sits about 0.8 of a line below the top
        tree += shape(id++, dx + left * k, dy + (first.y - step * 0.8) * k, (right - left) * k + 2, step * box.lines.length * k, paragraphs);
      }
      for (const t of turned) {
        // sideways text: its box is turned about its own middle
        const item = content.items.find(it => it.str && it.str.trim() && t.str.includes(it.str.trim())), m = item ? lib.Util.transform(vp.transform, item.transform) : [1, 0];
        const a = Math.atan2(m[1], m[0]), w = t.w * k, h = t.size * 1.2 * k, cx = dx + t.x * k + Math.cos(a) * w / 2 + Math.sin(a) * h * 0.3, cy = dy + t.y * k + Math.sin(a) * w / 2 - Math.cos(a) * h * 0.3;
        tree += shape(id++, cx - w / 2, cy - h / 2, w, h, `<a:p><a:pPr><a:buNone/></a:pPr>${run({ t: t.str, f: t.f, b: t.b, i: t.i, c: t.c }, t.size * k)}</a:p>`, a * 180 / Math.PI);
      }
      zip.file(`ppt/slides/slide${n}.xml`, `${XML}<p:sld ${NS}><p:cSld><p:spTree>${TREE}${tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
      zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(picture ? [['img', 'image', `../media/page${n}.${picture.ext}`]] : []), ...urls.map((u, i) => ['link' + i, 'hyperlink', u, true])]));
      slides.push(n);
      page.cleanup();
    }
  } finally { await doc.destroy(); (await real)?.destroy?.(); canvas.width = canvas.height = 0; }

  if (stopped()) throw new DOMException('Cancelled', 'AbortError');
  pack(zip, slides, size);
  const out = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }, m => progress(95 + m.percent / 20));
  const skipped = [];
  if (pictured) skipped.push(`${pictured} page(s) kept as a picture without editable text (scans or drawn lettering)`);
  if (unread) skipped.push(`${unread} page(s) whose text cannot be read reliably, kept as a picture`);
  return { blob: out, filename: file.name.replace(/\.pdf$/i, '') + '.pptx', skipped, pages: slides.length };
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rels = list => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, external]) => `<Relationship Id="${id}" Type="${REL}${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

// The parts every presentation needs around its slides.
function pack(zip, slides, size) {
  const kind = t => `application/vnd.openxmlformats-officedocument.${t}+xml`, over = (p, t) => `<Override PartName="/${p}" ContentType="${kind(t)}"/>`;
  zip.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${over('ppt/presentation.xml', 'presentationml.presentation.main')}${over('ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${over('ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${over('ppt/theme/theme1.xml', 'theme')}${slides.map(n => over(`ppt/slides/slide${n}.xml`, 'presentationml.slide')).join('')}</Types>`);
  zip.file('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]));
  zip.file('ppt/presentation.xml', `${XML}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((n, i) => `<p:sldId id="${256 + i}" r:id="s${n}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(size.w)}" cy="${emu(size.h)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.file('ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...slides.map(n => ['s' + n, 'slide', `slides/slide${n}.xml`])]));
  zip.file('ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${NS}><p:cSld><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  zip.file('ppt/slideLayouts/slideLayout1.xml', `${XML}<p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  const colour = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', font = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  zip.file('ppt/theme/theme1.xml', `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office">${[['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '44546A'], ['lt2', 'E7E6E6'], ['accent1', '4472C4'], ['accent2', 'ED7D31'], ['accent3', 'A5A5A5'], ['accent4', 'FFC000'], ['accent5', '5B9BD5'], ['accent6', '70AD47'], ['hlink', '0563C1'], ['folHlink', '954F72']].map(c => colour(...c)).join('')}</a:clrScheme><a:fontScheme name="Office"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="6350">${fill}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
}
