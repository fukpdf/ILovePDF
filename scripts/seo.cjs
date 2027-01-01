// Search and sharing tags for every indexable page, plus sitemap.xml. Runs last in the build; safe to re-run.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..', 'public'), SITE = 'https://ilovepdf.cyou', BRAND = 'ILovePDF', IMAGE = SITE + '/og-image.png';
const TITLES = {
  'merge-pdf': 'Merge PDF Files Online Free', 'split-pdf': 'Split PDF Pages Online Free', 'compress-pdf': 'Compress PDF Online Free',
  'pdf-to-word': 'PDF to Word Converter, Free', 'pdf-to-excel': 'PDF to Excel Converter, Free', 'pdf-to-powerpoint': 'PDF to PowerPoint Converter',
  'pdf-to-jpg': 'PDF to JPG Converter, Free', 'word-to-pdf': 'Word to PDF Converter, Free', 'excel-to-pdf': 'Excel to PDF Converter, Free',
  'powerpoint-to-pdf': 'PowerPoint to PDF Converter', 'jpg-to-pdf': 'JPG to PDF Converter, Free', 'html-to-pdf': 'HTML to PDF Converter, Free',
  'word-to-excel': 'Word to Excel Converter, Free', 'edit-pdf': 'Edit PDF Online Free', 'sign-pdf': 'Sign PDF Online Free',
  'watermark-pdf': 'Add Watermark to PDF Free', 'rotate-pdf': 'Rotate PDF Pages Online Free', 'crop-pdf': 'Crop PDF Online Free',
  'organize-pdf': 'Reorder PDF Pages Online Free', 'add-page-numbers': 'Add Page Numbers to PDF Free', 'redact-pdf': 'Redact PDF Online Free',
  'protect-pdf': 'Password Protect PDF Free', 'unlock-pdf': 'Unlock PDF Online Free', 'repair-pdf': 'Repair PDF Online Free',
  'scan-pdf': 'Scan to PDF Online Free', 'ocr-pdf': 'OCR PDF: Searchable PDF Free', 'compare-pdf': 'Compare PDF Files Online Free',
  'ai-summarizer': 'PDF Summarizer Online Free', 'translate-pdf': 'Translate PDF Online Free', 'workflow-builder': 'PDF Workflow Builder',
  'background-remover': 'Image Background Remover Free', 'crop-image': 'Crop Image Online Free', 'resize-image': 'Resize Image Online Free',
  'image-filters': 'Photo Filters Online Free', 'image-compressor': 'Compress Images Online Free', 'image-converter': 'Convert JPG, PNG and WebP Free',
  'zip-builder': 'Create a ZIP File Online Free', 'qr-code-generator': 'Free QR Code Generator', 'barcode-generator': 'Free Barcode Generator' };
const esc = s => s.replace(/&(?!\w+;|#\d+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => ['vendor', 'admin', 'index-chunks'].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []);
const storeFile = path.join(__dirname, 'lastmod.json');
const old = fs.existsSync(storeFile) ? JSON.parse(fs.readFileSync(storeFile, 'utf8')) : {}, store = {}, urls = [];
const today = new Date().toISOString().slice(0, 10);
for (const file of walk(root).sort()) {
  const before = fs.readFileSync(file, 'utf8');
  const url = (before.match(/<link\s+rel="canonical"\s+href="([^"]+)"/) || [])[1];
  if (!url || /<meta[^>]+name="robots"[^>]+noindex/i.test(before)) continue;
  let s = before;
  const slug = path.basename(file, '.html'), isTool = path.dirname(file) === root && TITLES[slug];
  if (isTool) s = s.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(TITLES[slug])} – ${BRAND}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(TITLES[slug])} – ${BRAND}"`)
    // Translate PDF sends text to a translation service, so it must not promise that nothing leaves the device.
    .replace(/(<meta name="description" content=")([^"]*?)\.? Free, and your files stay on your device\."/, (m, a, d) =>
      `${a}${d}. Free. ${slug === 'translate-pdf' ? 'Asks before sending any text for translation.' : 'Your files are handled with care.'}"`);
  const title = (s.match(/<title>([\s\S]*?)<\/title>/) || [])[1].trim();
  const desc = (s.match(/<meta\s+name="description"\s+content="([^"]*)"/) || [])[1] || title;
  const add = [];
  const need = (attr, key, value) => { if (!new RegExp(`<meta[^>]+${attr}="${key}"`).test(s)) add.push(`<meta ${attr}="${key}" content="${esc(value)}">`); };
  need('property', 'og:type', 'website'); need('property', 'og:title', title); need('property', 'og:description', desc);
  need('property', 'og:url', url); need('property', 'og:site_name', BRAND);
  if (!/property="og:image"/.test(s)) add.push(`<meta property="og:image" content="${IMAGE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`);
  need('name', 'twitter:card', 'summary_large_image'); need('name', 'twitter:image', (s.match(/property="og:image" content="([^"]+)"/) || [])[1] || IMAGE);
  if (url === SITE + '/' && !s.includes('"@type":"WebSite"')) add.push(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': SITE + '/#org', name: BRAND, url: SITE + '/', logo: SITE + '/icon-512.png' },
    { '@type': 'WebSite', '@id': SITE + '/#site', name: BRAND, url: SITE + '/', publisher: { '@id': SITE + '/#org' } }] })}</script>`);
  if (add.length) s = s.replace('</head>', () => add.join('') + '</head>');
  if (s !== before) fs.writeFileSync(file, s);
  // The date moves only when the page's content changes, so rebuilding never fakes freshness.
  const hash = crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
  store[url] = old[url] && old[url][0] === hash ? old[url] : [hash, today];
  urls.push(url);
}
fs.writeFileSync(storeFile, JSON.stringify(store, null, 1) + '\n');
fs.writeFileSync(path.join(root, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.sort().map(u => `<url><loc>${u}</loc><lastmod>${store[u][1]}</lastmod></url>`).join('\n') + '\n</urlset>\n');
console.log('[seo] pages in sitemap:', urls.length);
