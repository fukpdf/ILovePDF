"""Guide design: real screenshots of each tool, tool logo, author. Safe to re-run. Needs playwright, pillow, reportlab."""
import os, re, io, glob, sys
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
head = open('tests/e2e/run.py').read().split('outside = []')[0].replace('__file__', "os.path.abspath('tests/e2e/run.py')")
exec(head)
from playwright.sync_api import sync_playwright
def serve(route):
    u = route.request.url
    if not u.startswith(('http://site.test', 'blob:', 'data:')): return route.abort()
    f = 'public' + u.split('site.test', 1)[1].split('?')[0]
    if not os.path.isfile(f): f += '.html'
    if not os.path.isfile(f): return route.fulfill(status=404, body='')
    route.fulfill(body=open(f, 'rb').read(), content_type='text/javascript' if f.endswith(('.js', '.mjs')) else mimetypes.guess_type(f)[0] or 'text/html')
os.makedirs('public/blog/img', exist_ok=True)
def shot(pg, name):
    pg.add_style_tag(content='header.top{display:none!important}'); pg.wait_for_timeout(700)
    im = Image.open(io.BytesIO(pg.locator('main').screenshot(animations='disabled'))).convert('RGB')
    im.crop((0, 0, im.width, min(im.height, 760))).save(f'public/blog/img/{name}.webp', quality=80)
STEPS = [('upload', 'Upload screen', 'Choose your file or drop it on the page.'), ('preview', 'Preview screen', 'Check your file and set the options.'), ('download', 'Download screen', 'Save the finished file to your device.')]
def place_shots(h, figs):
    """Put each screenshot inside the how-to step it shows: upload under the file-choosing step,
    preview under the step after it (options / order), download under the last step."""
    m = re.search(r'<h2 id="how-to">.*?<ol>(.*?)</ol>', h, re.S)
    items = re.findall(r'<li>.*?</li>', m[1], re.S) if m else []
    if len(items) < 3: print('no step list, screenshots not placed'); return h
    up = next((i for i, x in enumerate(items[:-2]) if re.search(r'<strong>[^<]*(select|upload|drag|drop|choose|add|paste)', x, re.I)), 0)
    where = {up: 'upload', up + 1: 'preview', len(items) - 1: 'download'}
    new = m[1]
    for i, k in where.items():
        if k in figs: new = new.replace(items[i], items[i][:-5] + f'<!--gd--><div class="guide-shots">{figs[k]}</div><!--/gd--></li>')
    return h[:m.start(1)] + new + h[m.end(1):]
only = [a for a in sys.argv[1:] if not a.startswith('--')]  # e.g. merge-pdf
with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(viewport={'width': 760, 'height': 900}, reduced_motion='reduce', service_workers='block'); ctx.route('**/*', serve)
    for f in sorted(glob.glob('public/blog/*-guide.html')):
        slug = os.path.basename(f)[:-11]; tool = f'public/{slug}.html'
        if not os.path.isfile(tool) or (only and slug not in only): continue
        src = open(tool).read(); tid = re.search(r'data-tool="([\w-]+)"', src)[1]
        if '--html-only' not in sys.argv:
            pg = ctx.new_page(); pg.set_default_timeout(12000)
            try:
                pg.goto('http://site.test/' + slug); pg.wait_for_timeout(300); shot(pg, slug + '-upload')
                inp = pg.locator('input[type=file]')
                if inp.count():
                    acc = inp.get_attribute('accept')
                    if '.pdf' in acc: files = [pdf('Page', 3, True), pdf('Annex', 2, True)] if inp.get_attribute('multiple') is not None else pdf('Report', 3, True)
                    else: files = next(v for k, v in INPUT.items() if k in acc or (k == '.jpg' and 'image' in acc))
                    inp.set_input_files(files); pg.wait_for_selector('[data-step=preview]:not([hidden])'); shot(pg, slug + '-preview')
                    for k, v in {'password': 'demo123', 'text': 'DEMO', 'signatureText': 'M. Safdar'}.items():
                        el = pg.locator(f'[name={k}]')
                        if el.count(): el.first.fill(v)
                    pg.click('.go'); pg.wait_for_selector('.dl', state='visible'); shot(pg, slug + '-download')
            except Exception as e: print('partial', slug, str(e).split('\n')[0][:80], flush=True)
            pg.close()
        h = open(f).read()
        figs = {k: f'<figure><img src="/blog/img/{slug}-{k}.webp" alt="{slug.replace("-", " ")} {k} page" loading="lazy" width="{Image.open(x).width}" height="{Image.open(x).height}"><figcaption><b>{t}</b><span>{d}</span></figcaption></figure>'
                for k, t, d in STEPS for x in [f'public/blog/img/{slug}-{k}.webp'] if os.path.isfile(x)}
        logo = re.search(r'<div class="ticon">(<svg.*?</svg>)</div>', src, re.S)[1]
        h = re.sub(r'<!--gd-->.*?<!--/gd-->', '', h, flags=re.S)
        h = re.sub(r'(<header class="blog-article-header">)', lambda m: m[1] + f'<!--gd--><div class="guide-logo">{logo}</div><!--/gd-->', h, count=1)
        h = place_shots(h, figs)
        h = h.replace('By ILovePDF ·', 'By Muhammad Safdar ·').replace('"author":{"@type":"Organization","name":"ILovePDF","url":"https://ilovepdf.cyou"}', '"author":{"@type":"Person","name":"Muhammad Safdar"}')
        h = re.sub(r'<p>[^<]{0,60}is one of 35\+ free tools in the ILovePDF suite.*?</p>', lambda m: '<p>That is all there is to it. Try it once with a copy of your file, check the result, and you will know the steps for next time. ' + (re.search(r'Give it a spin:.*?(?=</p>)', m[0], re.S) or [''])[0] + '</p>', h, flags=re.S)
        mins = max(1, round(len(re.sub(r'<svg.*?</svg>|<script.*?</script>|<[^>]+>', ' ', h.split('<main', 1)[1].split('</main>')[0], flags=re.S).split()) / 200))
        h = re.sub(r'(<ul class="blog-trust-strip"[^>]*>)', lambda m: m[1] + f'<!--gd--><li class="read">{mins} min read</li><!--/gd-->', h, count=1)
        h = h.replace('<div class="blog-cta-box blog-cta-end">', '<!--gd--><div class="author-card"><b aria-hidden="true">MS</b><div><small>Written by</small><strong>Muhammad Safdar</strong></div></div><!--/gd--><div class="blog-cta-box blog-cta-end">', 1)
        def card(m):
            page = f'public/{m[1]}.html'
            if not os.path.isfile(page): return m[0]
            t = open(page).read()
            icon = re.search(r'<div class="ticon">(<svg.*?</svg>)</div>', t, re.S)
            name = re.search(r'blog-tool-card-name">(.*?)</span>', m[0], re.S)[1]
            return f'<a href="/{m[1]}">{icon[1] if icon else ""}{name}</a>'
        h = re.sub(r'<a href="/([\w-]+)" class="blog-tool-card">.*?</a>', card, h, flags=re.S)
        h = h.replace('class="blog-tool-card-grid"', 'class="next"')  # same component as the download page
        # the homepage's own seal badges, then a small label on each main heading
        seals = dict((re.search(r'<b>(.*?)</b>', x)[1], x) for x in re.findall(r'<figure class="seal".*?</figure>', open('content/home.html').read(), re.S))
        names = (['AES-256'] if slug == 'protect-pdf' else []) + ['Private', 'No sign-up', 'Free']
        row = ''.join(seals[n] for n in names)
        if slug == 'translate-pdf': row = row.replace('Files stay with you', 'Asks before sending')
        h = re.sub(r'<ul class="blog-trust-strip".*?</ul>', lambda m: m[0] + f'<!--gd--><div class="rich guide-seals"><div class="seals">{row}</div></div><!--/gd-->', h, count=1, flags=re.S)
        for hid, label, colour in [('how-to', 'Step by step', '#f38020'), ('why', 'Benefits', '#1f8a4c'), ('use-cases', 'Real use', '#2b6cd4'), ('tips', 'Pro tips', '#c2410c'), ('faq', 'Help', '#7c3aed')]:
            h = re.sub(rf'(<h2 id="{hid}">)', lambda m: f'<!--gd--><span class="gbadge" style="--c:{colour}">{label}</span><!--/gd-->' + m[1], h, count=1)
        open(f, 'w').write(h)
