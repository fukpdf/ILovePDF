"""Preview smoke test on emulated phones/tablets (Chromium emulation, not real devices or Safari).
Usage: python3 tests/e2e/mobile.py "iPhone SE" "Pixel 7" ..."""
import os, re, sys, glob
HERE = os.path.dirname(os.path.abspath(__file__)); __file__ = os.path.join(HERE, 'run.py')
exec(open(__file__).read().split('with sync_playwright() as p:')[0])
INPUT.setdefault('.pdf', pdf('P', 3))
MANY = {'merge', 'jpg-to-pdf', 'scan-to-pdf', 'compare'}
TOOLS = []
for f in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
    s = open(f, errors='ignore').read(); t = re.search(r'data-tool="([^"]+)"', s); a = re.search(r'type="file" accept="([^"]+)"', s)
    if t and a and 'data-step="preview"' in s:
        ext = next((e for e in a[1].split(',') if e in INPUT), None)
        if ext: TOOLS.append((t[1], os.path.basename(f), ext))
JS = """() => ({over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  small: [...document.querySelectorAll('[data-step=preview] button')].filter(b => b.offsetParent && (b.offsetWidth < 24 || b.offsetHeight < 24)).length,
  go: (g => !!g && g.getBoundingClientRect().right <= innerWidth + 1 && g.offsetHeight > 0)(document.querySelector('.go, aside a.big'))})"""
with sync_playwright() as p:
    browser = p.chromium.launch(); bad = []; count = 0
    for name in sys.argv[1:]:
        if name == 'Fold 280': d = dict(viewport={'width': 280, 'height': 653}, is_mobile=True, has_touch=True, device_scale_factor=2)
        else: d = {k: v for k, v in p.devices[name].items() if k != 'default_browser_type'}
        ctx = browser.new_context(**d); ctx.route('**/*', serve)
        for tool, page_name, ext in TOOLS:
            pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:80]))
            try:
                pg.goto('http://site.test/' + page_name)
                files = [pdf('A', 3), pdf('B', 2)] if tool in MANY and ext == '.pdf' else [INPUT[ext]]
                pg.set_input_files('input[type=file]', files); pg.wait_for_selector('.files li, .page, canvas', timeout=8000); pg.wait_for_timeout(350)
                r = pg.evaluate(JS); count += 1
                if r['over'] > 1 or r['small'] or not r['go'] or errors: bad.append((name, tool, r, errors[:1]))
                if os.environ.get('SHOTS') and tool in ('merge', 'organize', 'crop', 'compare'): pg.screenshot(path=f"{os.environ['SHOTS']}/m-{tool}-{d['viewport']['width']}.png")
            except Exception as e: bad.append((name, tool, str(e).split('\n')[0][:90]))
            pg.close()
        ctx.close()
    print('tools', len(TOOLS), 'checks', count, 'problems', len(bad)); [print(*b) for b in bad[:25]]
