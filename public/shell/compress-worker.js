// Real compression: re-encodes the images inside a PDF. Text and vectors are left untouched.
importScripts('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js');
// [MozJPEG quality, longest image side]. The side never drops below 1400 px (about 120 DPI on A4), so zooming stays readable.
const LADDER = [[85, 3000], [78, 2600], [72, 2200], [62, 2000], [50, 1800], [40, 1600], [30, 1400]];
const LEVELS = { light: LADDER[0], recommended: LADDER[2], strong: LADDER[6] };
let mozjpeg;
const { PDFDocument, PDFName, PDFRawStream, PDFArray, PDFDict, PDFNumber, decodePDFRawStream } = PDFLib;

// Undo PNG row filters used by /Predictor 10-15.
function unpredict(data, rowBytes, bpp) {
  const rows = Math.floor(data.length / (rowBytes + 1)), out = new Uint8Array(rows * rowBytes);
  for (let y = 0; y < rows; y++) {
    const type = data[y * (rowBytes + 1)];
    for (let x = 0; x < rowBytes; x++) {
      const i = y * rowBytes + x, a = x >= bpp ? out[i - bpp] : 0, b = y ? out[i - rowBytes] : 0, c = y && x >= bpp ? out[i - rowBytes - bpp] : 0;
      let add = 0;
      if (type === 1) add = a; else if (type === 2) add = b; else if (type === 3) add = (a + b) >> 1;
      else if (type === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[i] = data[y * (rowBytes + 1) + 1 + x] + add;
    }
  }
  return out;
}

async function bitmapOf(doc, stream) {
  const d = stream.dict, get = k => d.lookup(PDFName.of(k));
  if (get('ImageMask') || get('Decode') || get('Mask')) return null;
  const width = get('Width')?.asNumber(), height = get('Height')?.asNumber();
  if (get('BitsPerComponent')?.asNumber() !== 8 || !width || !height) return null;
  let space = get('ColorSpace'), channels = 0;
  if (space === PDFName.of('DeviceRGB')) channels = 3; else if (space === PDFName.of('DeviceGray')) channels = 1;
  else if (space instanceof PDFArray && space.lookup(0) === PDFName.of('ICCBased')) channels = space.lookup(1).dict.lookup(PDFName.of('N')).asNumber();
  if (channels !== 1 && channels !== 3) return null;
  const filter = get('Filter'), filters = filter instanceof PDFArray ? filter.asArray() : filter ? [filter] : [];
  const jpeg = filters[filters.length - 1] === PDFName.of('DCTDecode');
  const before = jpeg ? filters.slice(0, -1) : filters;
  let bytes = stream.contents;
  if (before.length) {
    const dict = PDFDict.withContext(doc.context), list = PDFArray.withContext(doc.context);
    before.forEach(f => list.push(f)); dict.set(PDFName.of('Filter'), list);
    bytes = decodePDFRawStream(PDFRawStream.of(dict, bytes)).decode();
  }
  if (jpeg) return createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  let parms = get('DecodeParms'); if (parms instanceof PDFArray) parms = parms.lookup(parms.size() - 1);
  const predictor = parms instanceof PDFDict ? parms.lookup(PDFName.of('Predictor'))?.asNumber() || 1 : 1;
  if (predictor >= 10) bytes = unpredict(bytes, width * channels, channels); else if (predictor !== 1) return null;
  if (bytes.length < width * height * channels) return null;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += channels) {
    rgba[i * 4] = bytes[j]; rgba[i * 4 + 1] = bytes[j + (channels === 3 ? 1 : 0)]; rgba[i * 4 + 2] = bytes[j + (channels === 3 ? 2 : 0)]; rgba[i * 4 + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, width, height));
}

async function squeeze(original, [quality, maxSide], progress) {
    const doc = await PDFDocument.load(original, { updateMetadata: false });
    const objects = doc.context.enumerateIndirectObjects();
    const masks = new Set();
    for (const [, o] of objects) if (o instanceof PDFRawStream) { const m = o.dict.get(PDFName.of('SMask')); if (m) masks.add(String(m)); }
    let seen = 0;
    for (const [ref, stream] of objects) {
      progress(seen++ / objects.length);
      if (!(stream instanceof PDFRawStream) || masks.has(String(ref)) || stream.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image') || stream.contents.length < 10000) continue;
      try {
        const bitmap = await bitmapOf(doc, stream); if (!bitmap) continue;
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        const small = new Uint8Array(await mozjpeg(pixels, { quality }));
        if (small.length > stream.contents.length * 0.9) continue;
        const dict = stream.dict.clone(doc.context);
        dict.delete(PDFName.of('DecodeParms'));
        dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode')); dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
        dict.set(PDFName.of('Width'), PDFNumber.of(canvas.width)); dict.set(PDFName.of('Height'), PDFNumber.of(canvas.height));
        dict.set(PDFName.of('Length'), PDFNumber.of(small.length));
        doc.context.assign(ref, PDFRawStream.of(dict, small));
      } catch (e) { /* an image this browser cannot decode stays as it is */ }
    }
  return doc.save({ useObjectStreams: true });
}

onmessage = async ({ data: { files, opts } }) => {
  try {
    if (!self.OffscreenCanvas) throw new Error('This browser is too old to compress PDFs. Please update it.');
    const original = new Uint8Array(await files[0].arrayBuffer());
    mozjpeg = (await import('/vendor/@jsquash/jpeg@1.6.0/encode.js')).default;
    let best, reached = true, attempt = 0;
    const total = opts.level === 'custom' ? 3 : 1, report = part => postMessage({ pct: Math.min(99, (attempt + part) / total * 100) });
    if (opts.level === 'custom') {
      const target = Number(opts.target);
      if (!(target > 0) || target >= original.length) throw new Error('Enter a size smaller than the current file.');
      // Binary search for the gentlest setting that fits the requested size.
      let low = 0, high = LADDER.length - 1, smallest;
      while (low <= high) {
        const mid = (low + high) >> 1, out = await squeeze(original, LADDER[mid], report); attempt++;
        if (!smallest || out.length < smallest.length) smallest = out;
        if (out.length <= target) { best = out; high = mid - 1; } else low = mid + 1;
      }
      if (!best) { best = smallest; reached = false; }
    } else best = await squeeze(original, LEVELS[opts.level] || LEVELS.recommended, report);
    if (best.length >= original.length) best = original;
    postMessage({ blob: new Blob([best], { type: 'application/pdf' }), filename: 'compressed.pdf', reached });
  } catch (e) { postMessage({ error: String((e && e.message) || e) }); }
};
