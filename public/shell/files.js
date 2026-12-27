// Image Compressor, Image Converter and ZIP Builder. Everything stays on the device.
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = '/vendor/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = rej; document.head.append(s);
});
const unique = (name, used) => { let n = name, i = 1; while (used.has(n)) n = name.replace(/(\.[^.]*)?$/, `-${++i}$1`); used.add(n); return n; };

async function redraw(file, type, quality) {
  const bitmap = await createImageBitmap(file), c = document.createElement('canvas'); c.width = bitmap.width; c.height = bitmap.height;
  const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(bitmap, 0, 0); bitmap.close();
  const blob = await new Promise(res => c.toBlob(res, type, quality));
  if (!blob || blob.type !== type) throw Error('This browser cannot save that image format.');
  return blob;
}

export async function run(tool, files, opts, stopped, progress) {
  const used = new Set(), results = [];
  if (tool !== 'zip-builder') {
    for (let i = 0; i < files.length; i++) {
      if (stopped()) throw Error('cancelled');
      const f = files[i], own = EXT[f.type] ? f.type : 'image/jpeg';
      const type = opts.format && opts.format !== 'keep' ? opts.format : own;
      let blob = await redraw(f, type, Number(opts.quality) || 0.8), name = f.name.replace(/\.[^.]*$/, '') + '.' + EXT[type];
      // Compressing must never hand back a bigger file in the same format.
      if (tool === 'image-compressor' && type === f.type && blob.size >= f.size) { blob = f; name = f.name; }
      results.push({ name: unique(name, used), blob }); progress((i + 1) / files.length * 100);
    }
    if (results.length === 1) return { blob: results[0].blob, filename: results[0].name };
  } else results.push(...files.map(f => ({ name: unique(f.name, used), blob: f })));
  await zipLib();
  const zip = new JSZip(); results.forEach(r => zip.file(r.name, r.blob));
  const level = Number(opts.level ?? 6);
  const blob = await zip.generateAsync({ type: 'blob', compression: level ? 'DEFLATE' : 'STORE', compressionOptions: { level: level || 1 } },
    m => { if (stopped()) throw Error('cancelled'); if (tool === 'zip-builder') progress(m.percent); });
  return { blob, filename: tool === 'zip-builder' ? 'files.zip' : 'images.zip' };
}
