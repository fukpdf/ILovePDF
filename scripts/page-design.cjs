// Heading plate (same look as the blog guides, no screenshots) on every page that is not a tool page. Safe to re-run.
const fs = require('fs');
process.chdir(__dirname + '/..');
const ICONS = ['pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel', 'pdf-to-jpg', 'excel-to-pdf', 'jpg-to-pdf', 'word-to-pdf', 'powerpoint-to-pdf'];
const deco = ICONS.map(n => '<i>' + fs.readFileSync(`public/${n}.html`, 'utf8').match(/<div class="ticon">(<svg[\s\S]*?<\/svg>)<\/div>/)[1] + '</i>').join('');
const OPEN = `<!--pl--><header class="plate"><div class="plate-deco" aria-hidden="true">${deco}</div><div class="plate-logo"><img src="/shell/logo.png" alt="" width="84" height="84"></div><!--/pl-->`;
const CLOSE = '<!--pl--></header><!--/pl-->';
const HERO = /(?:<nav class="download-breadcrumb"[\s\S]*?<\/nav>\s*)?<section class="download-hero">[\s\S]*?<\/section>/;
const LEGAL = /<h1>[\s\S]*?<\/h1>(?:\s*<p[^>]*>(?:<[^>]+>)?Last updated[\s\S]*?<\/p>)?/;
const PAGES = { index: /<h1>[\s\S]*?<\/h1>\s*<p class="sub">[\s\S]*?<\/p>\s*<p class="notice">[\s\S]*?<\/p>(?:\s*<input id="q"[^>]*>)?/,
  about: /<section class="about-hero">[\s\S]*?<\/section>/, blog: /<section class="blog-listing-hero">[\s\S]*?<\/section>/,
  privacy: LEGAL, terms: LEGAL, disclaimer: LEGAL, report: /<h1>[\s\S]*?<\/h1>/ };
for (const n of ['index', 'android', 'ios', 'mac', 'windows']) PAGES['download/' + n] = HERO;
for (const [name, block] of Object.entries(PAGES)) {
  const f = `public/${name}.html`;
  let h = fs.readFileSync(f, 'utf8').replace(/<!--pl-->[\s\S]*?<!--\/pl-->/g, '');
  const start = h.indexOf('<main'), m = h.slice(start).match(block);
  if (!m) throw new Error(f + ': heading block not found');
  const at = start + m.index;
  let body = m[0];  // download pages: the plate ends after the intro; buttons and notice stay below it
  if (name.startsWith('download/')) body = body.replace(/<\/h1>\s*<p>[\s\S]*?<\/p>/, x => x + '<!--pl--></section></header><section class="download-hero"><!--/pl-->');
  const compact = ['privacy', 'terms', 'disclaimer', 'report'].includes(name);  // little text: a low plate
  h = h.slice(0, at) + (compact ? OPEN.replace('class="plate"', 'class="plate plate-compact"') : OPEN) + body + (body === m[0] ? CLOSE : '') + h.slice(at + m[0].length);
  h = h.replace('</head>', () => '<!--pl--><link rel="stylesheet" href="/shell/plate.css"><!--/pl--></head>');
  fs.writeFileSync(f, h);
}
