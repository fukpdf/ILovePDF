"""Guide design: real screenshots of each tool, tool logo, author. Safe to re-run. Needs playwright, pillow, reportlab."""
import os, re, io, glob, sys
from PIL import Image, ImageDraw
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
def pointer(im, x, y):
    """White mouse arrow with click marks, its tip at (x, y)."""
    n = 4; layer = Image.new('RGBA', (110 * n, 110 * n)); d = ImageDraw.Draw(layer); o = 40  # tip inside the layer
    P = lambda pts: [((o + a) * n, (o + b) * n) for a, b in pts]
    d.ellipse(P([(-19, -19), (19, 19)]), fill=(243, 128, 32, 70), outline=(243, 128, 32, 255), width=3 * n)
    for seg in ([(-27, 0), (-37, 0)], [(-19, -19), (-27, -27)], [(0, -27), (0, -37)], [(19, -19), (27, -27)], [(-19, 19), (-27, 27)]):
        d.line(P(seg), fill=(255, 255, 255, 255), width=8 * n); d.line(P(seg), fill=(15, 23, 42, 255), width=4 * n)
    arrow = P([(0, 0), (0, 46), (11, 36), (18, 53), (28, 49), (21, 33), (35, 33)])
    d.line(arrow + arrow[:2], fill=(15, 23, 42, 255), width=7 * n, joint='curve'); d.polygon(arrow, fill=(255, 255, 255, 255))
    layer = layer.resize((110, 110), Image.LANCZOS); im.paste(layer, (round(x) - o, round(y) - o), layer)
def shot(pg, name, target, area='main'):
    pg.add_style_tag(content='header.top{display:none!important}'); pg.wait_for_timeout(700)
    im = Image.open(io.BytesIO(pg.locator(area).first.screenshot(animations='disabled'))).convert('RGB')
    box, main = pg.locator(target).first.bounding_box(), pg.locator(area).first.bounding_box()
    w = box['width']  # small button: its centre; wide button: near the right edge, clear of the label
    x, y = box['x'] - main['x'] + (w / 2 if w < 60 else w - 6), box['y'] - main['y'] + box['height'] * .82
    top = round(max(0, min(y + 70, im.height) - 760))  # a button far down moves the 760px window down to it
    im = im.crop((0, top, im.width, min(im.height, top + 760))); y -= top
    assert 0 < x < im.width and 0 < y < im.height, f'{name}: click target outside the screenshot'
    pointer(im, x, y); im.save(f'public/blog/img/{name}.webp', quality=85)
STEPS = [('upload', 'Upload screen', 'Click the button to choose your file.'), ('preview', 'Preview screen', 'Check your file and set the options.'),
         ('go', 'Start', 'Click this button to start.'), ('download', 'Download screen', 'Click Download to save the file.')]
CALC = {'numbers-to-words': ([('[name=number]', '1250')], '[data-a=copy]'),
        'currency-converter': ([('[name=amount]', '100'), ('select[name=to]', 'PKR')], 'select[name=to]')}
MOVE = '[data-step=preview] .files button[aria-label="Move later"]'
def place_shots(h, figs):
    """Put each screenshot inside the how-to step it shows: upload under the file-choosing step,
    preview under the step after it (options / order), download under the last step."""
    m = re.search(r'<h2 id="how-to">.*?<ol>(.*?)</ol>', h, re.S)
    items = re.findall(r'<li>.*?</li>', m[1], re.S) if m else []
    if len(items) < 3: print('no step list, screenshots not placed'); return h
    up = next((i for i, x in enumerate(items[:-2]) if re.search(r'<strong>[^<]*(select|upload|drag|drop|choose|add|paste|enter)', x, re.I)), 0)
    end = next((i for i in range(len(items) - 1, up, -1) if re.search(r'<strong>[^<]*(download|save|copy|read)', items[i], re.I)), len(items) - 1)
    mid = up + 1
    if 'go' not in figs:  # no extra shot: the preview, which points at the main button, goes under the step that says to click it
        mid = next((i for i in range(up + 1, end) if re.search(r'<strong>[^<]*(process|click|merge|run)', items[i], re.I)), up + 1)
    where = {up: 'upload', mid: 'preview', end: 'download'}
    if 'go' in figs: where[next((i for i in range(up + 2, len(items) - 1) if re.search(r'<strong>[^<]*(process|click|merge|start)', items[i], re.I)), up + 2)] = 'go'
    new = m[1]
    for i, k in where.items():
        if k in figs: new = new.replace(items[i], items[i][:-5] + f'<!--gd--><div class="guide-shots">{figs[k]}</div><!--/gd--></li>')
    return h[:m.start(1)] + new + h[m.end(1):]
def deco():
    """Document tool logos as small cards on the heading plate: four on each side."""
    names = ['pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel', 'pdf-to-jpg', 'excel-to-pdf', 'jpg-to-pdf', 'word-to-pdf', 'powerpoint-to-pdf']
    return ''.join('<i>' + re.search(r'<div class="ticon">(<svg.*?</svg>)</div>', open(f'public/{n}.html').read(), re.S)[1] + '</i>' for n in names)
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
                pg.goto('http://site.test/' + slug); pg.wait_for_timeout(300); pg.add_style_tag(content='.calc .note{display:none}'); shot(pg, slug + '-upload', *(['[name=number], [name=amount]', '.card'] if slug in CALC else ['[data-step=upload] [data-a=pick]']))
                inp = pg.locator('input[type=file]')
                if slug in CALC:
                    fill, target = CALC[slug]
                    for sel, v in fill: pg.select_option(sel, v) if 'select' in sel else pg.fill(sel, v)
                    pg.wait_for_timeout(500)
                    if slug != 'currency-converter': shot(pg, slug + '-preview', target)  # no rates offline: never show a made-up or failed result
                elif inp.count():
                    acc = inp.get_attribute('accept')
                    if '.pdf' in acc: files = [pdf('Page', 3, True), pdf('Annex', 2, True)] if inp.get_attribute('multiple') is not None else pdf('Report', 3, True)
                    else: files = next(v for k, v in INPUT.items() if k in acc or (k == '.jpg' and 'image' in acc))
                    inp.set_input_files(files); pg.wait_for_selector('[data-step=preview]:not([hidden])')
                    if slug == 'redact-pdf':  # mark an area first, as the reader has to
                        pg.wait_for_selector('.sheet canvas', state='visible'); pg.wait_for_timeout(500); pg.locator('.sheet canvas').evaluate("e => e.scrollIntoView({block: 'end'})"); b = pg.locator('.sheet canvas').bounding_box()
                        y = b['y'] + b['height'] - 170  # low on the page, so the marked area is in the screenshot
                        pg.mouse.move(b['x'] + 30, y); pg.mouse.down(); pg.mouse.move(b['x'] + b['width'] * .7, y + 60, steps=5); pg.mouse.up(); pg.evaluate('scrollTo(0, 0)')
                    if slug == 'workflow-builder': pg.select_option('[name=step1]', 'rotate-90')
                    pg.wait_for_selector('.go:not([disabled])')
                    moves = pg.locator(MOVE).count() > 1
                    shot(pg, slug + '-preview', MOVE if moves else '.go')
                    if moves: shot(pg, slug + '-go', '.go')
                    for k, v in {'password': 'demo123', 'text': 'DEMO', 'signatureText': 'M. Safdar'}.items():
                        el = pg.locator(f'[name={k}]')
                        if el.count(): el.first.fill(v)
                    if slug == 'translate-pdf': raise Exception('translation needs an outside service: no download shot')
                    pg.click('.go'); pg.wait_for_selector('.dl', state='visible'); shot(pg, slug + '-download', '.dl')
            except Exception as e: print('partial', slug, str(e).split('\n')[0][:80], flush=True)
            pg.close()
        h = open(f).read()
        figs = {k: f'<figure><img src="/blog/img/{slug}-{k}.webp" alt="{slug.replace("-", " ")} {k} page" loading="lazy" width="{Image.open(x).width}" height="{Image.open(x).height}"><figcaption><b>{t}</b><span>{d}</span></figcaption></figure>'
                for k, t, d in STEPS for x in [f'public/blog/img/{slug}-{k}.webp'] if os.path.isfile(x)}
        if 'go' in figs: figs['preview'] = figs['preview'].replace('Check your file and set the options.', 'Use the arrows under a file to change the order.')
        if slug in CALC and 'preview' in figs:
            figs['upload'] = figs['upload'].replace('Click the button to choose your file.', 'Click the box and type your number.')
            figs['preview'] = figs['preview'].replace('Preview screen', 'Result').replace('Check your file and set the options.', 'Read the result on the screen.' if slug == 'currency-converter' else 'Click Copy result to copy the words.')
        if slug == 'translate-pdf' and 'preview' in figs: figs['preview'] = figs['preview'].replace('Check your file and set the options.', 'Tick the agreement box, then click Translate.')
        logo = re.search(r'<div class="ticon">(<svg.*?</svg>)</div>', src, re.S)[1]
        h = re.sub(r'<!--gd-->.*?<!--/gd-->', '', h, flags=re.S)
        h = re.sub(r'(<header class="blog-article-header">)', lambda m: m[1] + f'<!--gd--><div class="guide-deco" aria-hidden="true">{deco()}</div><div class="guide-logo">{logo}</div><!--/gd-->', h, count=1)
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
    for name in ['best-pdf-tools', 'support-the-project']:  # no single tool: site logo, no screenshots
        f = f'public/blog/{name}.html'; h = re.sub(r'<!--gd-->.*?<!--/gd-->', '', open(f).read(), flags=re.S)
        h = h.replace('<header class="blog-article-header">', f'<header class="blog-article-header"><!--gd--><div class="guide-deco" aria-hidden="true">{deco()}</div><div class="guide-logo"><img src="/shell/logo.png" alt="" width="96" height="96"></div><!--/gd-->', 1)
        open(f, 'w').write(h)
