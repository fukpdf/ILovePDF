// Text of scanned pages, read on the device with the self-hosted Tesseract files. Nothing is uploaded.
const BASE = '/vendor/';
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
const limit = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(rej, ms, Error('ocr timeout')))]);

// A copy of the page without ruled lines, which make the reader skip table cells.
function unruled(canvas, scale) {
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
  const g = c.getContext('2d'); g.drawImage(canvas, 0, 0);
  const W = c.width, H = c.height, img = g.getImageData(0, 0, W, H), px = img.data, ink = new Uint8Array(W * H); let dark = 0;
  for (let i = 0; i < W * H; i++) dark += ink[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1 < 150 ? 1 : 0;
  const long = Math.round(45 * scale), thin = Math.round(4 * scale), rules = [];
  for (const [outer, inner, step, across] of [[H, W, 1, W], [W, H, W, 1]]) for (let o = 0; o < outer; o++) {
    let start = 0;
    for (let k = 0; k <= inner; k++) {
      if (k < inner && ink[o * across + k * step]) continue;
      if (k - start > long) for (let j = start; j < k; j++) {
        const p = o * across + j * step; let t = 1;
        for (const d of [-across, across]) for (let n = 1; n <= thin && ink[p + d * n]; n++) t++;
        if (t <= thin) rules.push(p);
      }
      start = k + 1;
    }
  }
  for (const p of rules) for (const d of [-W, -1, 0, 1, W]) if (p + d >= 0 && p + d < W * H) px.fill(255, (p + d) * 4, (p + d) * 4 + 4);
  g.putImageData(img, 0, 0);
  return { canvas: c, dark: dark / (W * H) };
}

export function reader() {
  const workers = {}; let locked = null, broken = false, misses = 0;
  async function worker(lang) {
    if (!window.Tesseract) await script(BASE + 'tesseract.js@5.1.1/dist/tesseract.min.js');
    return workers[lang] || (workers[lang] = await limit(Tesseract.createWorker(lang, 1, { workerPath: BASE + 'tesseract.js@5.1.1/dist/worker.min.js', corePath: BASE + 'tesseract.js-core@5.1.1', langPath: BASE + 'tessdata', workerBlobURL: false, errorHandler: () => {} }), 60000));
  }
  const recognize = async (canvas, lang) => (await limit((await worker(lang)).recognize(canvas), 60000)).data;
  return {
    // canvas: the rendered page; scale: canvas pixels per PDF point. null = keep the page as a picture.
    async read(canvas, scale) {
      if (broken) return null;
      const clean = unruled(canvas, scale);
      // Mostly dark pages are photographs; reading them is slow and yields noise.
      if (clean.dark > 0.3) return null;
      let data;
      try {
        data = await recognize(clean.canvas, locked || 'eng');
        // No language picker here: a poor English result is retried as Urdu, then Arabic.
        const retry = !locked && data.confidence < 65 && misses < 2;
        for (const lang of retry ? ['urd', 'ara'] : []) {
          const other = await recognize(clean.canvas, lang);
          if (other.confidence > data.confidence + 10) { data = other; if (other.confidence >= 65) { locked = lang; break; } }
        }
        if (retry && !locked) misses++;
      } catch { broken = true; return null; } finally { clean.canvas.width = clean.canvas.height = 0; }
      const items = [], boxes = [];
      for (const line of data.lines || []) {
        const size = Math.max(6, Math.round((line.bbox.y1 - line.bbox.y0) / scale * 0.85 * 2) / 2), y = (line.baseline?.y1 > line.bbox.y0 ? (line.baseline.y0 + line.baseline.y1) / 2 : line.bbox.y1) / scale;
        for (const w of line.words) {
          const str = w.text.trim(); if (!str || w.confidence < 30) continue;
          const b = w.bbox; boxes.push(b);
          items.push({ x: b.x0 / scale, y, w: (b.x1 - b.x0) / scale, size, str, b: false, i: false });
        }
      }
      // Unsure reading (handwriting, poor scan): the picture is more faithful than guessed text.
      if (data.confidence < 65 || items.reduce((t, p) => t + p.str.length, 0) < 15) return null;
      return { items, areas: leftovers(canvas, scale, boxes) };
    },
    close() { Object.values(workers).forEach(w => w.terminate()); },
  };
}

// Ink that no word accounts for (photos, logos, signatures, stamps), as boxes in PDF points.
function leftovers(canvas, scale, boxes) {
  const W = Math.round(canvas.width / scale), H = Math.round(canvas.height / scale), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, W, H);
  g.fillStyle = '#fff'; for (const b of boxes) g.fillRect(b.x0 / scale - 2, b.y0 / scale - 2, (b.x1 - b.x0) / scale + 4, (b.y1 - b.y0) / scale + 4);
  const px = g.getImageData(0, 0, W, H).data, ink = new Uint8Array(W * H); c.width = c.height = 0;
  for (let i = 0; i < W * H; i++) ink[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1 < 190 ? 1 : 0;
  // Ruled lines (tables, underlines) are long and thin; they are not pictures.
  const lines = [];
  for (const [outer, inner, step, across] of [[H, W, 1, W], [W, H, W, 1]]) for (let o = 0; o < outer; o++) {
    let start = 0;
    for (let k = 0; k <= inner; k++) {
      const at = o * across + k * step;
      if (k < inner && ink[at]) continue;
      if (k - start > 40) for (let j = start; j < k; j++) {
        const p = o * across + j * step; let thick = 1;
        for (const d of [-across, across]) for (let n = 1; n <= 5 && ink[p + d * n]; n++) thick++;
        if (thick <= 5) lines.push(p);
      }
      start = k + 1;
    }
  }
  lines.forEach(p => { ink[p] = 0; });
  const out = [], seen = new Uint8Array(W * H), R = 6;
  for (let i = 0; i < W * H; i++) {
    if (!ink[i] || seen[i]) continue;
    let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0; const todo = [i]; seen[i] = 1;
    while (todo.length) {
      const p = todo.pop(), x = p % W, y = (p - x) / W; n++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let yy = Math.max(0, y - R); yy <= Math.min(H - 1, y + R); yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(W - 1, x + R); xx++) { const q = yy * W + xx; if (ink[q] && !seen[q]) { seen[q] = 1; todo.push(q); } }
    }
    // Scanner shadows along the paper edge are ignored.
    const edge = x1 < 12 || x0 > W - 12 || y1 < 12 || y0 > H - 12;
    if (!edge && x1 - x0 >= 18 && y1 - y0 >= 10 && n >= 60) out.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return out;
}
