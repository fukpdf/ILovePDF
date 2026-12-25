// Removes ads, login scripts, translation bundles and the language picker from every page. Safe to re-run.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'public');
const HIDE = '<style id="no-extras">.footer-languages,.footer-sticker-language,.footer-lang-sel{display:none!important}</style>';
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
let changed = 0;
for (const file of walk(root).filter(f => f.endsWith('.html'))) {
  const before = fs.readFileSync(file, 'utf8');
  let s = before
    .replace(/[ \t]*<script\b[^>]*src="[^"]*(adsbygoogle\.js|\/js\/(auth-ui|firebase-init|runtime-ads|i18n|i18n-ext|special-page-i18n)\.js)[^"]*"[^>]*>\s*<\/script>\n?/g, '')
    .replace(/[ \t]*<ins\b[^>]*class="[^"]*adsbygoogle[^"]*"[^>]*>[\s\S]*?<\/ins>\n?/g, '')
    .replace(/<script>(?:(?!<\/script>)[\s\S])*?adsbygoogle(?:(?!<\/script>)[\s\S])*?<\/script>\n?/g, '');
  if (!s.includes('id="no-extras"') && s.includes('footer-lang')) s = s.replace('</head>', HIDE + '</head>');
  if (s !== before) { fs.writeFileSync(file, s); changed++; }
}
console.log('[strip-extras] pages changed:', changed);
