// pdf.js ignores /ActualText, where Office and browser PDFs keep the real letters of Urdu and Arabic clusters.
// This makes a copy used only to read text: each such cluster becomes one glyph that maps to its real letters.
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const WHITE = '\0\t\n\f\r ', STOP = WHITE + '()<>[]{}/%';
const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const hex = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
const unhex = h => (h.length % 2 ? h + '0' : h).replace(/../g, x => String.fromCharCode(parseInt(x, 16)));

// Content stream -> [operator, operands, first byte, last byte].
function parse(s) {
  const out = []; let i = 0, args = [], stack = [], from = -1;
  const push = v => (stack.length ? stack[stack.length - 1] : args).push(v);
  while (i < s.length) {
    const c = s[i];
    if (WHITE.includes(c)) { i++; continue; }
    if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    if (from < 0) from = i;
    if (c === '(') {
      let depth = 1, v = ''; i++;
      while (i < s.length && depth) {
        let d = s[i++];
        if (d === '\\') {
          const e = s[i++];
          if (e >= '0' && e <= '7') { let o = e; while (o.length < 3 && s[i] >= '0' && s[i] <= '7') o += s[i++]; v += String.fromCharCode(parseInt(o, 8) & 255); }
          else if (e === '\r') { if (s[i] === '\n') i++; } else if (e !== '\n') v += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[e] ?? e;
          continue;
        }
        if (d === '(') depth++; else if (d === ')' && !--depth) break;
        v += d;
      }
      push({ str: v });
    } else if (c === '<' && s[i + 1] === '<') { stack.push(Object.assign([], { dict: true })); i += 2; }
    else if (c === '>' && s[i + 1] === '>') { const a = stack.pop() || [], d = {}; for (let k = 0; k + 1 < a.length; k += 2) d[a[k].name] = a[k + 1]; push({ d }); i += 2; }
    else if (c === '<') { const e = s.indexOf('>', i); push({ str: unhex(s.slice(i + 1, e).replace(/\s/g, '')) }); i = e < 0 ? s.length : e + 1; }
    else if (c === '[') { stack.push([]); i++; } else if (c === ']') { push({ arr: stack.pop() || [] }); i++; }
    else {
      let e = i + 1; while (e < s.length && !STOP.includes(s[e])) e++;
      const t = s.slice(i, e); i = e;
      if (c === '/') push({ name: t.slice(1) }); else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) push(Number(t));
      else if (stack.length) push(t);
      else {
        // Inline image data is skipped whole; it is not text.
        if (t === 'ID') { const m = /[\s]EI(?=[\s]|$)/g; m.lastIndex = i + 1; const hit = m.exec(s); i = hit ? m.lastIndex : s.length; }
        out.push([t, args, from, i]); args = []; from = -1;
      }
    }
  }
  return out;
}
const textOf = str => {
  if (str.startsWith('\xFE\xFF')) { let t = ''; for (let k = 2; k + 1 < str.length; k += 2) t += String.fromCharCode(str.charCodeAt(k) << 8 | str.charCodeAt(k + 1)); return t; }
  return str;
};

export async function textCopy(bytes) {
  if (!window.PDFLib) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFNumber, decodePDFRawStream } = PDFLib, N = k => PDFName.of(k);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  if (doc.isEncrypted) return null;
  const ctx = doc.context, get = (d, k) => d instanceof PDFDict ? d.lookup(N(k)) : undefined, num = v => v instanceof PDFNumber ? v.asNumber() : undefined;
  const decode = s => s instanceof PDFRawStream ? latin(decodePDFRawStream(s).decode()) : '';
  // Glyph widths of a font, in thousandths.
  const widthsOf = font => {
    const map = new Map();
    if (get(font, 'Subtype') === N('Type0')) {
      const d = get(font, 'DescendantFonts')?.lookup(0), w = get(d, 'W');
      for (let i = 0; w && i < w.size();) {
        const a = num(w.lookup(i)), b = w.lookup(i + 1);
        if (b instanceof PDFArray) { for (let k = 0; k < b.size(); k++) map.set(a + k, num(b.lookup(k))); i += 2; }
        else { const v = num(w.lookup(i + 2)); for (let c = a; c <= num(b) && c - a < 70000; c++) map.set(c, v); i += 3; }
      }
      return { two: true, of: c => map.get(c) ?? num(get(d, 'DW')) ?? 1000 };
    }
    const first = num(get(font, 'FirstChar')) || 0, w = get(font, 'Widths');
    return { two: false, of: c => (w && c >= first && c - first < w.size() ? num(w.lookup(c - first)) : 500) };
  };
  const mappedBy = new Map();
  const mapped = font => {
    if (mappedBy.has(font)) return mappedBy.get(font);
    const set = new Set(), map = decode(get(font, 'ToUnicode'));
    for (const [, kind, body] of map.matchAll(/beginbf(char|range)([\s\S]*?)endbf/g)) {
      for (const m of body.matchAll(kind === 'char' ? /<(\w+)>\s*<\w*>/g : /<(\w+)>\s*<(\w+)>\s*(?:<\w*>|\[[^\]]*\])/g)) {
        for (let c = parseInt(m[1], 16), end = parseInt(m[2] || m[1], 16); c <= end && set.size < 70000; c++) set.add(c);
      }
    }
    mappedBy.set(font, map ? set : null); return mappedBy.get(font);
  };
  // LibreOffice justifies Arabic script by drawing an elongation glyph twice, overlapped, with no letter behind it.
  const kashida = (op, a, font) => {
    const v = a[0]?.arr; if (op !== 'TJ' || v?.length !== 3 || v[0].str?.length !== 1 || v[2].str !== v[0].str || typeof v[1] !== 'number') return false;
    const set = font && get(font, 'Subtype') !== N('Type0') ? mapped(font) : null; return !!set && !set.has(v[0].str.charCodeAt(0));
  };
  let changed = false, made = 0; const done = new Set(), synth = new Map();
  // One stand-in font per source font: it only has to say which letters and how wide.
  const standIn = font => synth.get(font) || synth.set(font, { name: 'ATx' + made++, font, codes: new Map(), list: [], ref: ctx.nextRef() }).get(font);
  const rewrite = (src, resources) => {
    const ops = parse(src), fonts = get(resources, 'Font');
    let current;
    if (!ops.some(([op, a]) => { if (op === 'Tf') current = fonts?.lookup(N(a[0].name)); return (op === 'BDC' && a[1]?.d?.ActualText && RTL.test(textOf(a[1].d.ActualText.str || ''))) || kashida(op, a, current); })) return null;
    let st = { font: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, w: null }, tm = [1, 0, 0, 1, 0, 0], lm = [...tm], span = null; const saved = [], out = [], used = new Set();
    const move = (x, y) => { lm = [lm[0], lm[1], lm[2], lm[3], x * lm[0] + y * lm[2] + lm[4], x * lm[1] + y * lm[3] + lm[5]]; tm = [...lm]; };
    const advance = x => { tm[4] += x * tm[0]; tm[5] += x * tm[1]; };
    const at = m => m.map(v => +v.toFixed(5)).join(' ') + ' Tm';
    const show = str => {
      if (!st.w) return;
      const codes = []; for (let k = 0; k < str.length; k += st.w.two ? 2 : 1) codes.push(st.w.two ? str.charCodeAt(k) << 8 | str.charCodeAt(k + 1) : str.charCodeAt(k));
      if (!span) out.push(`${at(tm)} <${hex(str)}> Tj`);
      for (const c of codes) {
        const x = (st.w.of(c) / 1000 * st.size + st.tc + (!st.w.two && c === 32 ? st.tw : 0)) * st.th;
        span?.glyphs.push({ m: [...tm], x, font: st.font, fontObj: st.fontObj, size: st.size, th: st.th });
        advance(x);
      }
    };
    const flush = () => {
      const { glyphs, text } = span; span = null;
      if (!glyphs.length) return;
      // Position and width come from the letters that take room; dots and marks sit on top of them.
      const main = glyphs.reduce((a, b) => (Math.abs(b.x) > Math.abs(a.x) ? b : a)), m = main.m, len = m[0] * m[0] + m[1] * m[1] || 1;
      let lo = Infinity, hi = -Infinity;
      for (const g of glyphs) { if (!g.x && g !== main) continue; const o = ((g.m[4] - m[4]) * m[0] + (g.m[5] - m[5]) * m[1]) / len; lo = Math.min(lo, o); hi = Math.max(hi, o + g.x); }
      const width = Math.max(0, Math.round((hi - lo) / (main.size * main.th || 1) * 1000));
      // pdf.js reorders right-to-left text letter by letter, so a cluster of several letters goes in reversed.
      const letters = RTL.test(text) && !/[0-9A-Za-z]/.test(text) ? [...text].reverse().join('') : text;
      const s = standIn(main.fontObj), key = width + '|' + letters;
      let code = s.codes.get(key); if (!code) { code = s.list.push({ width, letters }); s.codes.set(key, code); }
      used.add(s);
      out.push(`/${s.name} ${main.size} Tf ${at([m[0], m[1], m[2], m[3], m[4] + lo * m[0], m[5] + lo * m[1]])} <${code.toString(16).padStart(4, '0')}> Tj /${st.font} ${st.size} Tf`);
    };
    for (const [op, a, from, to] of ops) {
      if (op === 'BDC' && !span && a[1]?.d?.ActualText) { span = { text: textOf(a[1].d.ActualText.str || ''), glyphs: [] }; continue; }
      if (op === 'EMC' && span) { flush(); continue; }
      if (op === 'BDC' || op === 'BMC' || op === 'EMC') { if (!span) out.push(src.slice(from, to)); continue; }
      if (op === 'Td' || op === 'TD') { if (op === 'TD') st.tl = -a[1]; move(a[0], a[1]); continue; }
      if (op === 'T*') { move(0, -st.tl); continue; }
      if (op === 'Tm') { lm = [...a]; tm = [...a]; continue; }
      if (op === 'Tj') { show(a[0].str); continue; }
      if (op === "'" || op === '"') { if (op === '"') { st.tw = a[0]; st.tc = a[1]; out.push(`${a[0]} Tw ${a[1]} Tc`); } move(0, -st.tl); show(a[a.length - 1].str); continue; }
      if (!span && kashida(op, a, st.fontObj)) { span = { text: '\u0640', glyphs: [] }; for (const v of a[0].arr) if (typeof v === 'number') advance(-v / 1000 * st.size * st.th); else show(v.str); flush(); continue; }
      if (op === 'TJ') { for (const v of a[0].arr) if (typeof v === 'number') advance(-v / 1000 * st.size * st.th); else show(v.str); continue; }
      if (op === 'BT') { tm = [1, 0, 0, 1, 0, 0]; lm = [...tm]; }
      else if (op === 'q') saved.push({ ...st }); else if (op === 'Q') st = saved.pop() || st;
      else if (op === 'Tf') { const f = fonts?.lookup(N(a[0].name)); st.font = a[0].name; st.size = a[1]; st.fontObj = f; st.w = f ? widthsOf(f) : null; }
      else if (op === 'Tc') st.tc = a[0]; else if (op === 'Tw') st.tw = a[0]; else if (op === 'Tz') st.th = a[0] / 100; else if (op === 'TL') st.tl = a[0];
      out.push(src.slice(from, to));
    }
    let dict = fonts;
    if (dict) for (const s of used) dict.set(N(s.name), s.ref);
    return out.join('\n');
  };
  // Forms drawn by a page hold text of their own.
  const forms = resources => {
    const x = get(resources, 'XObject'); if (!x) return;
    for (const [, ref] of x.entries()) {
      const s = ctx.lookup(ref); if (done.has(ref) || !(s instanceof PDFRawStream) || s.dict.lookup(N('Subtype')) !== N('Form')) continue;
      done.add(ref);
      const own = s.dict.lookup(N('Resources')) || resources, out = rewrite(decode(s), own);
      if (out !== null) {
        const dict = {}; for (const [k, v] of s.dict.entries()) if (!['Length', 'Filter', 'DecodeParms'].includes(k.decodeText())) dict[k.decodeText()] = v;
        ctx.assign(ref, ctx.flateStream(Uint8Array.from(out, c => c.charCodeAt(0)), dict)); changed = true;
      }
      forms(own);
    }
  };
  for (const page of doc.getPages()) {
    const resources = page.node.Resources(), c = page.node.Contents(); if (!resources || !c) continue;
    const streams = c instanceof PDFArray ? c.asArray().map(r => ctx.lookup(r)) : [c];
    const out = rewrite(streams.map(decode).join('\n'), resources);
    if (out !== null) { page.node.set(N('Contents'), ctx.register(ctx.flateStream(Uint8Array.from(out, x => x.charCodeAt(0))))); changed = true; }
    forms(resources);
  }
  if (!changed) return null;
  for (const s of synth.values()) {
    const base = get(s.font, 'BaseFont') || N('Arial');
    const u = s.list.map((g, i) => `<${(i + 1).toString(16).padStart(4, '0')}> <${[...Array(g.letters.length)].map((_, k) => g.letters.charCodeAt(k).toString(16).padStart(4, '0')).join('') || '200B'}>`);
    let cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for (let i = 0; i < u.length; i += 100) cmap += `${Math.min(100, u.length - i)} beginbfchar\n${u.slice(i, i + 100).join('\n')}\nendbfchar\n`;
    cmap += 'endcmap CMapName currentdict /CMap defineresource pop end end';
    const descriptor = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: base, Flags: 4, FontBBox: [0, -300, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -300, CapHeight: 700, StemV: 80 }));
    const child = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: base, CIDSystemInfo: { Registry: PDFLib.PDFString.of('Adobe'), Ordering: PDFLib.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: descriptor, W: s.list.flatMap((g, i) => [i + 1, [g.width]]) }));
    ctx.assign(s.ref, ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: base, Encoding: 'Identity-H', DescendantFonts: [child], ToUnicode: ctx.register(ctx.flateStream(cmap)) }));
  }
  return doc.save({ useObjectStreams: false });
}

// Some PDFs (ours among them) are already read correctly, and the copy then spells their words
// backwards. True when the copy's words are mostly mirror images of the original's.
export function flipped(original, copy) {
  const words = c => c.items.flatMap(i => i.str.match(/[\u0620-\u06D3\u06FA-\u06FF]{3,}/g) || []);
  const known = new Set(words(original)); let same = 0, mirrored = 0;
  for (const w of words(copy)) if (known.has(w)) same++; else if (known.has([...w].reverse().join(''))) mirrored++;
  return mirrored > same;
}
