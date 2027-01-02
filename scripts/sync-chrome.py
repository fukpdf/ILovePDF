#!/usr/bin/env python3
"""Give the standalone pages the same header and footer as the rest of the site.
public/about.html is the single source. Run again after changing either one."""
import glob, re
src = open('public/about.html').read()
head = re.search(r'<header class="top">.*?</header>', src, re.S)[0]
head = re.sub(r' (data-shell|aria-current="[^"]*")', '', head).replace('<header class="top">', '<header class="top sh">')
foot = re.search(r'<footer>.*?</footer>', src, re.S)[0]
foot = foot.replace('<a href="#" data-translate translate="no">Translate this page</a>', '').replace(' data-shell', '').replace('<footer>', '<footer class="sf">')
css = '<link rel="stylesheet" href="/shell/chrome.css">'
for f in ['public/404.html', 'public/report.html', 'public/offline.html'] + glob.glob('public/download/*.html'):
    h = open(f).read()
    h = re.sub(r'<script[^>]+src="/js/chrome\.js[^"]*"[^>]*></script>', '<script src="/shell/icons.js" defer></script>', h)
    h = re.sub(r'<link rel="stylesheet" href="/shell/(footer|chrome)\.css">', '', h)
    h = re.sub(r'<header class="top sh">.*?</header>|<footer\b.*?</footer>', '', h, flags=re.S)
    h = h.replace('</head>', css + '</head>', 1)
    h = re.sub(r'(<body[^>]*>)', lambda m: m[1] + head, h, count=1)
    h = h.replace('</body>', foot + '</body>', 1)
    open(f, 'w').write(h)
