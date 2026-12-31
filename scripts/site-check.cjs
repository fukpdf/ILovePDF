// Release check for the static site: every local script, stylesheet and image a page names exists, and live JS parses.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
process.chdir(__dirname + '/..');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk('public'), bad = [];
for (const f of files.filter(f => f.endsWith('.html'))) {
  const h = fs.readFileSync(f, 'utf8').replace(/<script\b(?![^>]*\bsrc=)[\s\S]*?<\/script>/g, '');
  for (const [, u] of h.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="(\/[^"/][^"?#]*\.(?:js|css|png|webp|svg|ico|json))(?=["?#])/g))
    if (!fs.existsSync('public' + u)) bad.push(`${f}: missing ${u}`);
}
const code = files.filter(f => /^public\/(shell|js|workers)\//.test(f) && f.endsWith('.js'));
for (const f of code) {
  for (const [, u] of fs.readFileSync(f, 'utf8').matchAll(/['"](\/(?:js|workers|shell|vendor)\/[\w@./-]+\.js)['"]/g))
    if (!fs.existsSync('public' + u)) bad.push(`${f}: missing ${u}`);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad.push(f + ': syntax error'); }
}
execFileSync(process.execPath, ['--check', 'server.js']);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`Site check passed: ${files.length} files`);
