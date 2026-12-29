// Text of scanned pages, read on the device with the self-hosted Tesseract files. Nothing is uploaded.
const BASE = '/vendor/';
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
const limit = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(rej, ms, Error('ocr timeout')))]);

const blank = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); return [c, g]; };

// The tilt of the text lines: the angle at which rows of ink line up most sharply.
export function tilt(canvas) {
  const k = Math.min(1, 800 / canvas.width), [c, g] = blank(Math.round(canvas.width * k), Math.round(canvas.height * k));
  g.drawImage(canvas, 0, 0, c.width, c.height);
  const px = g.getImageData(0, 0, c.width, c.height).data, pts = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4] < 140) pts.push(x, y);
  c.width = c.height = 0;
  if (pts.length < 400 || pts.length > 400000) return 0;
  const score = deg => {
    const slope = Math.tan(deg * Math.PI / 180), rows = new Map(); let sum = 0;
    for (let i = 0; i < pts.length; i += 2) { const r = Math.round(pts[i + 1] - pts[i] * slope); rows.set(r, (rows.get(r) || 0) + 1); }
    rows.forEach(n => { sum += n * n; }); return sum;
  };
  let best = 0, top = score(0);
  for (let d = -8; d <= 8; d += 0.5) { const v = score(d); if (v > top) { top = v; best = d; } }
  for (let d = best - 0.4; d <= best + 0.4; d += 0.1) { const v = score(d); if (v > top) { top = v; best = d; } }
  return Math.abs(best) < 0.3 ? 0 : best;
}

// Even lighting: each pixel is compared with the paper around it, so shadows of a phone photo disappear.
export function flatten(canvas) {
  const W = canvas.width, H = canvas.height, [c, g] = blank(W, H); g.drawImage(canvas, 0, 0);
  const img = g.getImageData(0, 0, W, H), px = img.data, B = 48, bw = Math.ceil(W / B), bh = Math.ceil(H / B), [s, sg] = blank(bw, bh), paper = sg.createImageData(bw, bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const seen = [];
    for (let y = by * B; y < Math.min(H, (by + 1) * B); y += 4) for (let x = bx * B; x < Math.min(W, (bx + 1) * B); x += 4) { const i = (y * W + x) * 4; seen.push(px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1); }
    seen.sort((a, b) => a - b);
    const i = (by * bw + bx) * 4; paper.data.fill(Math.max(60, seen[Math.floor(seen.length * 0.9)]), i, i + 3); paper.data[i + 3] = 255;
  }
  sg.putImageData(paper, 0, 0);
  const [f, fg] = blank(W, H); fg.drawImage(s, 0, 0, bw, bh, 0, 0, bw * B, bh * B);
  const bg = fg.getImageData(0, 0, W, H).data;
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) px[i + k] = Math.min(255, px[i + k] * 255 / bg[i]);
  g.putImageData(img, 0, 0); s.width = s.height = f.width = f.height = 0;
  return c;
}
export function turn(canvas, deg) {
  const [c, g] = blank(canvas.width, canvas.height);
  g.translate(c.width / 2, c.height / 2); g.rotate(-deg * Math.PI / 180); g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return c;
}

// A copy of the page without ruled lines, which make the reader skip table cells.
export function unruled(canvas, scale) {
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

// Pages read at the same time: one core is left for the page itself, and phones or unknown memory stay modest.
export const lanes = () => Math.max(1, Math.min((navigator.hardwareConcurrency || 2) - 1, (navigator.deviceMemory || 4) >= 8 ? 4 : 2));

// Urdu and Arabic use the models in tessdata; every other language uses the fast models, under their own cache key.
export async function createWorker(lang) {
  if (!window.Tesseract) await script(BASE + 'tesseract.js@5.1.1/dist/tesseract.min.js');
  const model = lang === 'urd' || lang === 'ara' ? { langPath: BASE + 'tessdata' } : { langPath: BASE + 'tessdata_fast', cachePath: 'fast' };
  const made = await limit(Tesseract.createWorker(lang, 1, { workerPath: BASE + 'tesseract.js@5.1.1/dist/worker.min.js', corePath: BASE + 'tesseract.js-core@5.1.1', workerBlobURL: false, errorHandler: () => {}, ...model }), 60000);
  // Set explicitly, so a page reads the same whatever this worker did before it.
  await made.setParameters({ tessedit_pageseg_mode: '3' });
  return made;
}

// language: fixed by the person; without it English is tried first, then Urdu and Arabic.
export function reader(language) {
  // Each lane has its own workers, so pages in flight never share one.
  const all = [], free = Array.from({ length: lanes() }, () => ({})), waiting = []; let locked = language || null, broken = false, misses = 0;
  const take = () => free.length ? free.pop() : new Promise(res => waiting.push(res)), give = lane => (waiting.length ? waiting.shift()(lane) : free.push(lane));
  async function worker(lane, lang) {
    if (lane[lang]) return lane[lang];
    const made = await createWorker(lang);
    all.push(made); return (lane[lang] = made);
  }
  const recognize = async (lane, canvas, lang) => (await limit((await worker(lane, lang)).recognize(canvas), 60000)).data;
  return {
    // canvas: the rendered page; scale: canvas pixels per PDF point. null = keep the page as a picture.
    async read(canvas, scale) {
      const lane = await take();
      try { return await readOn(lane, canvas, scale); } finally { give(lane); }
    },
    close() { all.forEach(w => w.terminate()); },
  };
  async function readOn(lane, canvas, scale) {
      if (broken) return null;
      let even = flatten(canvas), page = canvas;
      const deg = tilt(even);
      if (deg) { const straight = turn(even, deg); even.width = even.height = 0; even = straight; page = turn(canvas, deg); }
      const clean = unruled(even, scale);
      // Mostly dark pages are photographs; reading them is slow and yields noise.
      if (clean.dark > 0.3) { even.width = even.height = clean.canvas.width = clean.canvas.height = 0; return null; }
      let data;
      try {
        data = await recognize(lane, clean.canvas, locked || 'eng');
        // No language picker here: a poor English result is retried as Urdu, then Arabic.
        const retry = !locked && data.confidence < 65 && misses < 2;
        for (const lang of retry ? ['urd', 'ara'] : []) {
          const other = await recognize(lane, clean.canvas, lang);
          if (other.confidence > data.confidence + 10) { data = other; if (other.confidence >= 65) { locked = lang; break; } }
        }
        if (retry && !locked) misses++;
      } catch { broken = true; return null; }
      const items = [], boxes = [];
      for (const line of data.lines || []) {
        const size = Math.max(6, Math.round((line.bbox.y1 - line.bbox.y0) / scale * 0.85 * 2) / 2), y = (line.baseline?.y1 > line.bbox.y0 ? (line.baseline.y0 + line.baseline.y1) / 2 : line.bbox.y1) / scale;
        for (const w of line.words) {
          const str = w.text.trim(); // Lone marks with low confidence are remains of table rules and specks.
          if (!str || w.confidence < 30 || !/[\p{L}\p{N}]/u.test(str) && w.confidence < 75) continue;
          const b = w.bbox; boxes.push(b);
          items.push({ x: b.x0 / scale, y, w: (b.x1 - b.x0) / scale, size, str, b: false, i: false });
        }
      }
      // Short words the page pass skipped are read again one by one; what still cannot be read stays a picture.
      const areas = [], sure = data.confidence >= 65;
      let tries = 0;
      for (const a of leftovers(clean.canvas, scale, boxes)) {
        if (sure && a.h <= 22 && a.w <= 250 && tries++ < 40) {
          try {
            const w = await worker(lane, locked || 'eng'), rect = { left: Math.max(0, Math.round((a.x - 4) * scale)), top: Math.max(0, Math.round((a.y - 4) * scale)), width: Math.round((a.w + 8) * scale), height: Math.round((a.h + 8) * scale) };
            rect.width = Math.min(rect.width, clean.canvas.width - rect.left); rect.height = Math.min(rect.height, clean.canvas.height - rect.top);
            await w.setParameters({ tessedit_pageseg_mode: '7' });
            const again = (await limit(w.recognize(clean.canvas, { rectangle: rect }), 20000)).data;
            await w.setParameters({ tessedit_pageseg_mode: '3' });
            const str = again.text.trim();
            if (again.confidence >= 70 && /[\p{L}\p{N}]/u.test(str)) {
              // Same baseline and size as the line it sits on, so it lands in the right table row.
              const near = items.find(p => Math.abs(p.y - (a.y + a.h)) < p.size * 0.6);
              items.push({ x: a.x, y: near ? near.y : a.y + a.h, w: a.w, size: near ? near.size : Math.max(6, a.h * 1.2), str, b: false, i: false }); continue;
            }
          } catch { broken = true; }
        }
        areas.push(a);
      }
      even.width = even.height = clean.canvas.width = clean.canvas.height = 0;
      // Unsure reading (handwriting, poor scan): the picture is more faithful than guessed text.
      if (data.confidence < 65 || items.reduce((t, p) => t + p.str.length, 0) < 15) return null;
      // page is the straightened original: pictures are cut from it at the positions found on the evened copy.
      return { items, page, areas };
  }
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
    if (!edge && x1 - x0 >= 8 && y1 - y0 >= 6 && n >= 20) out.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return out;
}
