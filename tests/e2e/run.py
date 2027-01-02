from pypdf import PdfWriter
"""Browser tests for the new tool screen. Needs: playwright, reportlab, pypdf, cryptography, python-docx, openpyxl, python-pptx, pillow."""
import io, os, re, sys, mimetypes, zipfile
from playwright.sync_api import sync_playwright
from reportlab.pdfgen import canvas
from pypdf import PdfReader, PdfWriter
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
ENGINE = re.search(r"process\.env\.ENGINE\|\|'([^']+)", open(os.path.join(ROOT, '..', 'scripts', 'build-shell-pages.cjs')).read())[1].split(',')
def saved(save):
    o = io.BytesIO(); save(o); return o.getvalue()
def upload(name, data): return {'name': name, 'mimeType': 'application/octet-stream', 'buffer': data}
def pdf(tag, n, long=False):
    o = io.BytesIO(); c = canvas.Canvas(o)
    for i in range(n):
        c.drawString(100, 600, f'{tag}{i+1}')
        if long:
            c.drawString(100, 560, 'This page has real selectable text, long enough to skip OCR.')
            c.drawString(100, 540, 'Invoices, letters and reports normally contain far more than this.')
        c.showPage()
    c.save(); return upload(tag + '.pdf', o.getvalue())
d = Document(); d.add_paragraph('ZEBRA42'); w = Workbook(); w.active.append(['ZEBRA42']); pr = Presentation()
pr.slides.add_slide(pr.slide_layouts[1]).shapes.title.text = 'ZEBRA42'
INPUT = {'.docx': upload('a.docx', saved(d.save)), '.xlsx': upload('a.xlsx', saved(w.save)), '.pptx': upload('a.pptx', saved(pr.save)),
         '.html': upload('a.html', b'<h1>ZEBRA42</h1><img src=x onerror="window.PWNED=1">'),
         '.jpg': upload('a.jpg', saved(lambda o: Image.new('RGB', (400, 300), (200, 30, 30)).save(o, 'JPEG')))}
OPTIONS = {'rotate': {'degrees': '90'}, 'crop': {'cropLeft': '10'}, 'organize': {'pageOrder': '3,1,2'}, 'edit': {'text': 'X'}, 'watermark': {'text': 'X'},
           'sign': {'signatureText': 'X'}, 'crop-image': {'width': '50', 'height': '50'}, 'resize-image': {'width': '100', 'height': '80'},
           'image-filters': {'filter': 'grayscale'}, 'workflow': {'step1': 'rotate-90'}}
outside = []
CONFIG = open(os.path.join(ROOT, 'js', 'tools-config.js')).read()
def slug(tool):
    found = re.search(r"'([a-z0-9-]+)'\s*:\s*\{\s*id:\s*'%s'" % tool, CONFIG)
    return found[1] if found and os.path.isfile(f'{ROOT}/{found[1]}.html') else tool + '-v2'
URDU_FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def serve(route):
    u = route.request.url
    if not u.startswith(('http://site.test', 'blob:', 'data:')): ('googlesyndication' in u) or outside.append(u); return route.abort()
    f = ROOT + u.split('site.test', 1)[1].split('?')[0]
    if not os.path.isfile(f): f += '.html'
    if not os.path.isfile(f): return route.fulfill(status=404, body='')
    kind = 'text/javascript' if f.endswith(('.js', '.mjs')) else mimetypes.guess_type(f)[0] or 'text/html'
    route.fulfill(body=open(f, 'rb').read(), content_type=kind)
def result(page):
    page.click('.go'); page.wait_for_selector('.dl', state='visible', timeout=60000)
    with page.expect_download() as dl: page.click('.dl')
    return dl.value.suggested_filename, open(dl.value.path(), 'rb').read()
def pages(data): return [p.extract_text().strip() for p in PdfReader(io.BytesIO(data)).pages]
failed = []
with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(accept_downloads=True); ctx.route('**/*', serve)
    def test(name, tool, files, check):
        page = ctx.new_page(); errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            page.goto(f'http://site.test/{slug(tool)}'); page.wait_for_timeout(300); page.set_input_files('input[type=file]', files)
            check(page); assert not errors, errors; print('PASS', name, flush=True)
        except Exception as e: failed.append(name); print('FAIL', name, str(e)[:200], flush=True)
        page.close()
    def merge(pg):
        pg.wait_for_selector('.go:not([disabled])'); assert pages(result(pg)[1]) == ['A1', 'A2', 'B1']
    def split(pg):
        pg.wait_for_selector('.page'); pg.click('.page[data-i="1"]'); assert pages(result(pg)[1]) == ['P1', 'P3']
    def split_zip(pg):
        pg.wait_for_selector('.page'); pg.check('[value=each]'); assert len(zipfile.ZipFile(io.BytesIO(result(pg)[1])).namelist()) == 3
    def split_ranges(pg):
        pg.wait_for_selector('.page'); pg.fill('.range', '9'); assert pg.locator('.go').is_disabled()
        pg.fill('.range', '1-2, 3'); pg.check('[value=ranges]')
        if os.environ.get('SHOT2'): pg.screenshot(path=os.environ['SHOT2'])
        z = zipfile.ZipFile(io.BytesIO(result(pg)[1])); assert [pages(z.read(n)) for n in z.namelist()] == [['P1', 'P2'], ['P3']]
    def locked_office(pg):
        pg.wait_for_function("document.querySelector('.msg').textContent.includes('password protected')")
    test('locked docx message', 'word-to-pdf', upload('locked.docx', bytes.fromhex('D0CF11E0A1B11AE1') + bytes(2000)), locked_office)
    test('split ranges', 'split', [pdf('P', 3)], split_ranges)
    def shot(pg, n):
        if os.environ.get('SHOTS'): pg.screenshot(path=f"{os.environ['SHOTS']}/{n}.png")
    def rotations(pg): return [(p.extract_text().strip(), p.rotation) for p in PdfReader(io.BytesIO(result(pg)[1])).pages]
    def grid_organize(pg):
        pg.wait_for_selector('[data-a=gdel] >> nth=2'); pg.click('[data-a=gdel][data-i="1"]'); pg.click('[data-a=reverse]'); pg.click('[data-a=grot][data-i="0"]'); shot(pg, 'organize')
        got = rotations(pg); assert got == [('P3', 90), ('P1', 0)], got
    def grid_rotate(pg):
        pg.wait_for_selector('[data-a=grot] >> nth=2'); pg.click('[data-a=rotall]'); pg.click('[data-a=grot][data-i="1"]'); shot(pg, 'rotate')
        got = rotations(pg); assert got == [('P1', 90), ('P2', 180), ('P3', 90)], got
    def overlays(name, field, value, expect):
        def run(pg):
            pg.wait_for_selector('.view >> nth=2'); pg.fill(f'[name={field}]', value); assert pg.locator('.pv span').last.inner_text() == expect; shot(pg, name)
        return run
    test('organize grid', 'organize', [pdf('P', 3)], grid_organize)
    test('rotate grid', 'rotate', [pdf('P', 3)], grid_rotate)
    test('watermark preview', 'watermark', [pdf('P', 3)], overlays('watermark', 'text', 'DRAFT', 'DRAFT'))
    test('page number preview', 'page-numbers', [pdf('P', 3)], overlays('page-numbers', 'startFrom', '5', '7'))
    test('all pages preview', 'protect', [pdf('P', 3)], lambda pg: (pg.wait_for_selector('.view >> nth=2'), shot(pg, 'all-pages')))
    def crop_drag(pg):
        pg.wait_for_selector('.cropbox'); pg.wait_for_timeout(200); b = pg.locator('.frame').bounding_box()
        pg.mouse.move(b['x'], b['y']); pg.mouse.down(); pg.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); pg.mouse.up()
        shot(pg, 'crop'); assert Image.open(io.BytesIO(result(pg)[1])).size == (200, 150)
    def resize_live(pg):
        pg.wait_for_selector('.liveview'); pg.fill('[name=width]', '200'); pg.fill('[name=height]', '100')
        pg.wait_for_function("document.querySelector('.liveview small').textContent.includes('200 × 100')"); shot(pg, 'resize')
        assert Image.open(io.BytesIO(result(pg)[1])).size == (200, 100)
    def filter_live(pg):
        pg.wait_for_selector('.liveview'); pg.select_option('[name=filter]', 'grayscale')
        pg.wait_for_function("document.querySelector('.liveview img').style.filter === 'grayscale(1)'"); shot(pg, 'filter')
    test('crop drag', 'crop-image', [INPUT['.jpg']], crop_drag)
    test('resize preview', 'resize-image', [INPUT['.jpg']], resize_live)
    test('filter preview', 'image-filters', [INPUT['.jpg']], filter_live)
    def doc_view(tool):
        def run(pg):
            pg.wait_for_selector('.docview'); pg.wait_for_timeout(500); assert not pg.evaluate('!!window.PWNED'); shot(pg, 'doc-' + tool)
            assert len(pg.locator('.docview').get_attribute('srcdoc')) > 250
        return run
    for t, e in (('word-to-pdf', '.docx'), ('word-to-excel', '.docx'), ('excel-to-pdf', '.xlsx'), ('html-to-pdf', '.html')):
        test('content preview ' + t, t, [INPUT[e]], doc_view(t))
    def excel_pdf(pg):
        pg.wait_for_selector('.go:not([disabled])'); got = PdfReader(io.BytesIO(result(pg)[1])).pages
        text = ' '.join(p.extract_text() for p in got)
        assert len(got) == 2 and all(w in text for w in ('Merged title', '$1,234.50', '05/01/2026', 'Second sheet')) and 'HIDDEN' not in text, (len(got), text)
        assert '2,469' in text or '2469' in text, text
        assert 'could not be calculated' not in pg.inner_text('[data-step=done]')
    def book():
        from datetime import date
        w = Workbook(); s = w.active; s.merge_cells('A1:C1'); s['A1'] = 'Merged title'; s.append([1234.5, date(2026, 1, 5), '=A2*2']); s.append(['HIDDEN'])
        s['A2'].number_format = '$#,##0.00'; s['B2'].number_format = 'dd/mm/yyyy'; s.column_dimensions['A'].width = s.column_dimensions['B'].width = 16; s.row_dimensions[3].hidden = True
        w.create_sheet('Two')['A1'] = 'Second sheet'; return upload('book.xlsx', saved(w.save))
    test('excel to pdf cells, formats, sheets', 'excel-to-pdf', [book()], excel_pdf)
    def excel_unknown(pg):
        pg.wait_for_selector('.go:not([disabled])'); text = PdfReader(io.BytesIO(result(pg)[1])).pages[0].extract_text()
        assert '0' not in text and '2 formula(s) that could not be calculated' in pg.inner_text('[data-step=done]'), text
    def unknown_book():
        w = Workbook(); w.active.append(['Label', '=NOTAFUNCTION(1)', '=B1']); return upload('n.xlsx', saved(w.save))
    test('excel to pdf never guesses a formula', 'excel-to-pdf', [unknown_book()], excel_unknown)
    def excel_urdu(pg):
        pg.wait_for_selector('.go:not([disabled])'); page = PdfReader(io.BytesIO(result(pg)[1])).pages[0]
        assert any('Naskh' in str(f.get_object()['/BaseFont']) for f in page['/Resources']['/Font'].values())
    def urdu_book():
        w = Workbook(); w.active.sheet_view.rightToLeft = True; w.active.append(['اردو', 'رقم', 5]); return upload('u.xlsx', saved(w.save))
    test('excel to pdf urdu', 'excel-to-pdf', [urdu_book()], excel_urdu)
    def deck(pg):
        pg.wait_for_selector('.go:not([disabled])'); got = PdfReader(io.BytesIO(result(pg)[1])).pages
        text = ' '.join(p.extract_text() for p in got)
        assert len(got) == 2 and (float(got[0].mediabox.width), float(got[0].mediabox.height)) == (720, 540), len(got)
        assert all(w in text for w in ('Deck title', 'Bullet line', 'CellText')) and 'HIDDEN' not in text, text
    def deck_file():
        from pptx import Presentation
        from pptx.util import Inches
        d = Presentation(); a = d.slides.add_slide(d.slide_layouts[1]); a.shapes.title.text = 'Deck title'; a.placeholders[1].text = 'Bullet line'
        d.slides.add_slide(d.slide_layouts[6]).shapes.add_table(1, 1, Inches(1), Inches(1), Inches(4), Inches(1)).table.cell(0, 0).text = 'CellText'
        h = d.slides.add_slide(d.slide_layouts[5]); h.shapes.title.text = 'HIDDEN'; h._element.set('show', '0'); return upload('deck.pptx', saved(d.save))
    test('powerpoint to pdf slides, text, table', 'powerpoint-to-pdf', [deck_file()], deck)
    def slides(pg):
        pg.wait_for_selector('.go:not([disabled])'); from pptx import Presentation
        d = Presentation(io.BytesIO(result(pg)[1]))
        text = [x.text_frame.text for s in d.slides for x in s.shapes if x.has_text_frame]
        assert len(d.slides) == 2 and any('First page heading' in t for t in text) and any('Second page' in t for t in text), text
    def two_pages():
        def make(path):
            c = canvas.Canvas(path); c.drawString(72, 760, 'First page heading'); c.rect(72, 600, 200, 100, fill=1); c.showPage(); c.drawString(72, 760, 'Second page'); c.showPage(); c.save()
        return upload('two.pdf', saved(make))
    test('pdf to powerpoint keeps editable text', 'pdf-to-powerpoint', [two_pages()], slides)
    def jpg_layout(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.select_option('[name=orientation]', 'portrait'); pg.select_option('[name=margin]', 'small')
        pg.click('[data-a=rot][data-i="0"]'); shot(pg, 'jpg-to-pdf')
        got = [(round(float(p.mediabox.width)), round(float(p.mediabox.height)), p.rotation) for p in PdfReader(io.BytesIO(result(pg)[1])).pages]
        assert got == [(842, 595, 90), (595, 842, 0)], got
    test('jpg to pdf layout', 'jpg-to-pdf', [INPUT['.jpg'], {**INPUT['.jpg'], 'name': 'b.jpg'}], jpg_layout)
    test('content preview powerpoint', 'powerpoint-to-pdf', [INPUT['.pptx']], doc_view('powerpoint-to-pdf'))
    def compare_view(pg):
        pg.wait_for_selector('.cmpgrid figure >> nth=5'); assert pg.locator('.cmpgrid span').count() == 1; shot(pg, 'compare')
    test('compare side by side', 'compare', [pdf('A', 3), pdf('B', 2)], compare_view)
    def scan_rotate(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.click('[data-a=rot][data-i="0"]'); shot(pg, 'scan')
        box = PdfReader(io.BytesIO(result(pg)[1])).pages[0].mediabox; assert box.height > box.width, box
    test('scan rotate', 'scan-to-pdf', [INPUT['.jpg']], scan_rotate)
    def unlock_view(pg):
        w = PdfWriter(); [w.add_page(p) for p in PdfReader(io.BytesIO(pdf('L', 2)['buffer'])).pages]; w.encrypt('abc', algorithm='AES-256')
        pg.set_input_files('input[type=file]', [upload('l.pdf', saved(w.write))]); pg.wait_for_function("document.querySelector('.files').textContent.includes('Password protected')")
        assert pg.locator('.view').count() == 0; pg.fill('[name=password]', 'abc'); pg.wait_for_selector('.view >> nth=1'); shot(pg, 'unlock')
    test('unlock preview', 'unlock', [pdf('P', 1)], unlock_view)
    def out(pg): return PdfReader(io.BytesIO(result(pg)[1])).pages
    def place(pg, k, fx, fy):
        b = pg.locator('.pv').nth(k).bounding_box(); pg.mouse.click(b['x'] + b['width'] * fx, b['y'] + b['height'] * fy)
    def crop_pdf(pg):
        pg.wait_for_selector('.pv >> nth=1'); pg.wait_for_timeout(300); b = pg.locator('.pv').first.bounding_box()
        pg.mouse.move(b['x'] + b['width'] * .25, b['y'] + b['height'] * .25); pg.mouse.down(); pg.mouse.move(b['x'] + b['width'] * .75, b['y'] + b['height'] * .75); pg.mouse.up(); shot(pg, 'pdf-crop')
        got = out(pg)[1]; assert abs(float(got.cropbox.width) / float(got.mediabox.width) - .5) < .03, got.cropbox
    def placed(field, name):
        def run(pg):
            pg.wait_for_selector('.pv >> nth=1'); pg.wait_for_timeout(300); pg.fill(f'[name={field}]', 'MARK'); place(pg, 1, .2, .3); shot(pg, name)
            at = []; got = out(pg); page = got[1]
            import subprocess, tempfile
            with tempfile.NamedTemporaryFile(suffix='.pdf') as tmp:
                w = PdfWriter(); w.add_page(page); w.write(tmp.name)
                xml = subprocess.run(['pdftotext', '-bbox', tmp.name, '-'], capture_output=True, text=True, check=True).stdout
            box = re.search(r'xMin="([\d.]+)" yMin="[\d.]+" xMax="[\d.]+" yMax="([\d.]+)">MARK', xml)
            if box: at.append((float(box[1]) / float(page.mediabox.width), 1 - float(box[2]) / float(page.mediabox.height)))
            assert at and abs(at[0][0] - .2) < .03 and abs(at[0][1] - .7) < .03, at
            assert 'MARK' not in got[0].extract_text()
        return run
    test('crop pdf drag', 'crop', [pdf('P', 2)], crop_pdf)
    test('edit click placement', 'edit', [pdf('P', 2)], placed('text', 'pdf-edit'))
    test('sign click placement', 'sign', [pdf('P', 2)], placed('signatureText', 'pdf-sign'))
    def translate_consent(pg):
        pg.wait_for_selector('.go:not([disabled])'); sent = []; pg.on('request', lambda r: 'mymemory' in r.url and sent.append(r.url))
        pg.click('.go'); pg.wait_for_function("document.querySelector('.msg').textContent.includes('Tick the box')"); assert not sent
    def bg_view(pg):
        pg.wait_for_selector('.liveview img'); shot(pg, 'bg')
    test('translate needs consent', 'translate', [pdf('P', 2)], translate_consent)
    test('background preview', 'background-remover', [INPUT['.jpg']], bg_view)
    def summary(pg):
        pg.wait_for_selector('.go:not([disabled])'); name, data = result(pg); assert name.endswith('.txt') and b'Sentence' in data, name
    b = io.BytesIO(); c = canvas.Canvas(b)
    for i in range(30): c.drawString(60, 800 - i * 22, f'Sentence {i} explains that the quarterly report shows steady growth in sales.')
    c.save(); test('ai summary', 'ai-summarize', [{'name': 't.pdf', 'mimeType': 'application/pdf', 'buffer': b.getvalue()}], summary)
    test('merge', 'merge', [pdf('A', 2), pdf('B', 1)], merge)
    def merge_rotate(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.click('[data-a=az]'); pg.click('[data-a=az]')
        assert pg.locator('.files li b').first.inner_text().startswith('B')
        pg.click('[data-a=rot][data-i="0"]')
        if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'], full_page=True)
        got = PdfReader(io.BytesIO(result(pg)[1])).pages
        assert [p.rotation for p in got] == [90, 0, 0], [p.rotation for p in got]
    test('merge rotate and sort', 'merge', [pdf('A', 2), pdf('B', 1)], merge_rotate)
    test('split', 'split', [pdf('P', 3)], split)
    test('split zip', 'split', [pdf('P', 3)], split_zip)
    def protect(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.fill('[name=password]', 'secret9'); r = PdfReader(io.BytesIO(result(pg)[1]))
        assert r.is_encrypted and r.decrypt('secret9') and 'A1' in r.pages[0].extract_text()
    test('protect encrypts', 'protect', [pdf('A', 1)], protect)
    o = io.BytesIO(); c = canvas.Canvas(o, encrypt='secret9'); c.drawString(100, 600, 'L1'); c.showPage(); c.save(); locked = upload('l.pdf', o.getvalue())
    def unlock(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.fill('[name=password]', 'wrong'); pg.click('.go')
        pg.wait_for_function("document.querySelector('.msg').textContent.includes('not correct')")
        pg.fill('[name=password]', 'secret9'); r = PdfReader(io.BytesIO(result(pg)[1])); assert not r.is_encrypted and r.pages[0].extract_text().strip() == 'L1'
    test('unlock decrypts, rejects wrong password', 'unlock', [locked], unlock)
    for tool in [t for t in ENGINE if t not in ('protect', 'unlock', 'ocr')]:
        accept = re.search(r'accept="([^"]+)"', open(f'{ROOT}/{slug(tool)}.html').read())[1].split(',')
        if tool in ('rotate', 'organize'): continue  # covered by the grid tests
        if tool in ('translate', 'ai-summarize'): continue  # own tests (translate calls an outside service)
        ext = next((e for e in accept if e in INPUT), accept[0])
        files = [pdf('Z', 3, tool.startswith('pdf-to'))] if ext == '.pdf' else [INPUT[ext]]
        if tool == 'compare': files.append(pdf('Y', 2))
        def run(pg, tool=tool):
            pg.wait_for_selector('.go:not([disabled])')
            for k, v in OPTIONS.get(tool, {}).items():
                el = pg.locator(f'[name={k}]'); el.select_option(v) if el.evaluate('e=>e.tagName') == 'SELECT' else el.fill(v)
            name, data = result(pg); ext = name.rsplit('.', 1)[1]
            if ext == 'pdf': assert PdfReader(io.BytesIO(data)).pages
            elif ext in ('docx', 'xlsx', 'pptx', 'zip'): assert zipfile.ZipFile(io.BytesIO(data)).namelist()
            else: Image.open(io.BytesIO(data)).verify()
            if tool == 'organize': assert pages(data) == ['Z3', 'Z1', 'Z2']
            if tool == 'rotate': assert PdfReader(io.BytesIO(data)).pages[0].rotation == 90
            assert not pg.evaluate('!!window.PWNED'), 'script from upload ran'
        test(tool, tool, files, run)
    def scan(text, font, **kw):
        from PIL import ImageDraw, ImageFont
        im = Image.new('RGB', (1240, 1754), 'white'); g = ImageDraw.Draw(im); f = ImageFont.truetype(font, 56)
        for i in range(6): g.text((1140 if kw else 100, 150 + i * 120), text, font=f, fill='black', **kw)
        return upload('s.pdf', saved(lambda o: im.save(o, 'PDF', resolution=150)))
    def ocr(lang, expected):
        def run(pg):
            pg.wait_for_selector('.go:not([disabled])'); pg.select_option('[name=language]', lang); pg.select_option('[name=outputFormat]', 'txt')
            out = result(pg)[1].decode('utf-8', 'ignore'); print('  OCR', lang, repr(out.strip()[:90])); assert expected in out
        return run
    test('ocr english', 'ocr', [scan('Invoice total amount payable', 'DejaVuSans.ttf')], ocr('eng', 'Invoice'))
    if os.path.exists(URDU_FONT):
        test('ocr urdu', 'ocr', [scan('یہ پاکستان کی کتاب ہے', URDU_FONT, direction='rtl', anchor='ra')], ocr('urd', 'پاکستان'))
    def searchable(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.select_option('[name=language]', 'urd'); pg.select_option('[name=outputFormat]', 'searchable-pdf')
        from pypdf import PdfReader
        data = result(pg)[1]; page = PdfReader(io.BytesIO(data)).pages[0]
        assert 'پاکستان' in page.extract_text() or 'ناتسکاپ' in page.extract_text(), page.extract_text()[:100]
        assert '/XObject' in page['/Resources'] and len(data) > 10000, 'original scan must stay'
    if os.path.exists(URDU_FONT):
        test('ocr: urdu searchable pdf keeps the scan', 'ocr', [scan('یہ پاکستان کی کتاب ہے', URDU_FONT, direction='rtl', anchor='ra')], searchable)
    def redact(pg):
        pg.wait_for_selector('.sheet canvas', state='visible'); pg.wait_for_function("document.querySelector('.at').textContent")
        box = pg.locator('.sheet canvas').bounding_box(); pg.mouse.move(box['x'] + 5, box['y'] + 5); pg.mouse.down()
        pg.mouse.move(box['x'] + box['width'] - 5, box['y'] + box['height'] * 0.4, steps=5); pg.mouse.up()
        data = result(pg)[1]; r = PdfReader(io.BytesIO(data))
        assert len(r.pages) == 2 and all(not p.extract_text().strip() for p in r.pages) and b'SECRET' not in data
        im = r.pages[0].images[0].image.convert('L'); assert im.getpixel((im.width // 2, im.height // 5)) < 30 and im.getpixel((im.width // 2, im.height * 3 // 4)) > 220
    test('redact removes text', 'redact', [pdf('SECRET', 2)], redact)
    def words(pg):
        pg.fill('[name=number]', '1250'); pg.wait_for_function("document.querySelector('output').textContent.includes('thousand')")
        pg.select_option('[name=mode]', 'check'); t = pg.inner_text('output'); print('  N2W', t); assert 'only' in t.lower() and 'dollar' in t.lower()
        pg.fill('[name=number]', 'abc'); assert 'valid number' in pg.inner_text('output')
    ctx.route('**/currencies/usd.json', lambda r: r.fulfill(json={'date': '2026-12-25', 'usd': {'pkr': 280, 'eur': 0.5}}, headers={'Access-Control-Allow-Origin': '*'}))
    def money(pg):
        pg.fill('[name=amount]', '10'); pg.wait_for_function("document.querySelector('output').textContent.includes('2,800')")
        pg.click('[data-a=swap]'); assert '0.0357' in pg.inner_text('output')
    for name, tool, fn in [('numbers to words', 'numbers-to-words', words), ('currency', 'currency-converter', money)]:
        page = ctx.new_page(); errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        try: page.goto(f'http://site.test/{slug(tool)}'); fn(page); assert not errors, errors; print('PASS', name)
        except Exception as e: failed.append(name); print('FAIL', name, str(e)[:200])
        page.close()
    def squeeze(pg):
        pg.wait_for_selector('.go:not([disabled])'); data = result(pg)[1]; r = PdfReader(io.BytesIO(data))
        assert len(data) < photo_size * 0.6 and 'KEEP' in r.pages[0].extract_text(), (len(data), photo_size)
    from reportlab.lib.utils import ImageReader
    shot = io.BytesIO(); Image.effect_noise((600, 800), 40).resize((2400, 3200)).convert('RGB').save(shot, 'JPEG', quality=96); shot.seek(0)
    o = io.BytesIO(); c = canvas.Canvas(o); c.drawImage(ImageReader(shot), 0, 0, 595, 842); c.drawString(50, 800, 'KEEP'); c.showPage(); c.save(); photo_size = len(o.getvalue())
    test('compress shrinks images, keeps text', 'compress', [upload('p.pdf', o.getvalue())], squeeze)
    def custom(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.select_option('[name=level]', 'custom')
        pg.fill('.amount', '1'); pg.select_option('.unit', '1073741824'); pg.click('.go')
        assert 'smaller size' in pg.inner_text('.msg') and pg.is_hidden('.dl'), 'oversize value was processed'
        want = photo_size // 2; pg.select_option('.unit', '1024'); pg.fill('.amount', str(want // 1024)); data = result(pg)[1]
        assert len(data) <= want and 'KEEP' in PdfReader(io.BytesIO(data)).pages[0].extract_text(), (len(data), want)
    test('compress custom size, blocks bigger value', 'compress', [upload('p.pdf', o.getvalue())], custom)
    pic = lambda n, fmt, ext: upload(n + ext, saved(lambda o: Image.effect_noise((600, 400), 60).convert('RGB').save(o, fmt, quality=98)))
    def smaller(pg):
        pg.wait_for_selector('.go:not([disabled])'); name, data = result(pg); assert name.endswith('.jpg') and len(data) < len(photo['buffer']) * .8, (name, len(data))
    photo = pic('a', 'JPEG', '.jpg'); test('image compressor', 'image-compressor', [photo], smaller)
    def converted(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.select_option('[name=format]', 'image/png'); name, data = result(pg)
        assert sorted(zipfile.ZipFile(io.BytesIO(data)).namelist()) == ['a.png', 'b.png']
    test('image converter, two files', 'image-converter', [pic('a', 'JPEG', '.jpg'), pic('b', 'JPEG', '.jpg')], converted)
    def zipped(pg):
        pg.wait_for_selector('.go:not([disabled])'); name, data = result(pg); z = zipfile.ZipFile(io.BytesIO(data))
        assert z.read('n.txt') == b'hello' and z.read('n-2.txt') == b'again' and z.testzip() is None
    test('zip builder', 'zip-builder', [upload('n.txt', b'hello'), upload('n.txt', b'again')], zipped)
    for tool, value in [('qr-code-generator', 'hello'), ('barcode-generator', 'ABC-123')]:
        page = ctx.new_page()
        try:
            page.goto(f'http://site.test/{tool}'); page.fill('[name=text]', value); page.wait_for_selector('[data-a=png]:not([disabled])'); page.click('[data-a=png]')
            page.wait_for_selector('.dl', state='visible')
            with page.expect_download() as dl: page.click('.dl')
            Image.open(dl.value.path()).verify(); assert page.evaluate('scrollY') < 200; print('PASS', tool)
        except Exception as e: failed.append(tool); print('FAIL', tool, str(e)[:200])
        page.close()
    def word_layout(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1]))
        t = '\n'.join(x.text for x in d.paragraphs)
        assert t.index('LEFT0') < t.index('LEFT11') < t.index('RIGHT0') < t.index('RIGHT11'), t[:200]
        assert [c.text for c in d.tables[0].rows[1].cells] == ['Banana', '', '20']
        assert any(r.bold and 'Heavy' in r.text for x in d.paragraphs for r in x.runs)
        assert d.sections[0].page_width > d.sections[0].page_height
    def two_columns():
        o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(842, 595)); c.setFont('Helvetica', 10)
        for i in range(12): c.drawString(60, 500 - i * 13, f'LEFT{i} words of the left column'); c.drawString(450, 500 - i * 13, f'RIGHT{i} words of the right column')
        c.showPage(); c.setFont('Helvetica-Bold', 10); c.drawString(60, 540, 'Heavy words'); c.setFont('Helvetica', 10)
        for r, row in enumerate([['Name', 'Qty', 'Price'], ['Banana', '', '20'], ['Apple', '3', '10']]):
            for k, v in enumerate(row): c.drawString(60 + k * 150, 500 - r * 18, v)
        c.save(); return upload('cols.pdf', o.getvalue())
    test('pdf to word: columns, table, bold, page size', 'pdf-to-word', [two_columns()], word_layout)
    def word_rich(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1])); xml = d.element.body.xml
        t = '\n'.join(x.text for x in d.paragraphs)
        assert xml.count('<pic:pic>') == 1 and '    total = 1' in t and '中文测试' in t and 'w:hyperlink' in xml, t[:200]
    def rich():
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.cidfonts import UnicodeCIDFont
        pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
        o = io.BytesIO(); c = canvas.Canvas(o); c.setFont('Courier', 10); c.drawString(60, 780, 'def f():'); c.drawString(84, 767, 'total = 1')
        for i, h in enumerate([30, 80, 50, 110, 65, 95]): c.rect(80 + i * 40, 500, 25, h, fill=1)
        c.setFont('STSong-Light', 12); c.drawString(60, 450, '中文测试'); c.linkURL('https://example.org/x', (60, 445, 200, 462)); c.save()
        return upload('rich.pdf', o.getvalue())
    test('pdf to word: chart, code indent, CJK, link', 'pdf-to-word', [rich()], word_rich)
    def word_ocr(pg):
        pg.wait_for_selector('.go:not([disabled])', timeout=120000); d = Document(io.BytesIO(result(pg)[1]))
        t = '\n'.join(x.text for x in d.paragraphs)
        assert 'tenant shall pay' in t and [c.text for c in d.tables[0].rows[1].cells] == ['Chairs', '12', '4500'], t[:200]
    def scanned_page():
        from PIL import Image, ImageDraw, ImageFont
        from reportlab.lib.utils import ImageReader
        im = Image.new('RGB', (1654, 2339), 'white'); g = ImageDraw.Draw(im); f = ImageFont.load_default(size=34)
        for i in range(6): g.text((150, 260 + i * 48), 'The tenant shall pay the agreed rent on time every month.', font=f, fill='black')
        for r, row in enumerate([['Item', 'Quantity', 'Price'], ['Chairs', '12', '4500'], ['Tables', '3', '9800']]):
            for k, v in enumerate(row): g.text((170 + k * 380, 920 + r * 60), v, font=f, fill='black')
        for k in range(4): g.line((150 + k * 380, 905, 150 + k * 380, 1085), fill='black', width=3); g.line((150, 905 + k * 60, 1290, 905 + k * 60), fill='black', width=3)
        b = io.BytesIO(); im.rotate(3, fillcolor='white', resample=Image.BICUBIC).save(b, 'PNG'); b.seek(0); o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(595, 842)); c.drawImage(ImageReader(b), 0, 0, 595, 842); c.save()
        return upload('scan.pdf', o.getvalue())
    test('pdf to word: scanned page becomes editable text', 'pdf-to-word', [scanned_page()], word_ocr)
    def word_running(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1])); s = d.sections[0]
        assert 'ACME Report' in s.header.paragraphs[0].text and 'PAGE' in s.footer._element.xml and 'ACME' not in d.element.body.xml
    def running_pages():
        o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(595, 842))
        for n in range(1, 5): c.drawString(60, 815, 'ACME Report'); c.drawString(280, 25, f'Page {n}'); c.drawString(60, 500, f'Body of page {n}.'); c.showPage()
        c.save(); return upload('running.pdf', o.getvalue())
    test('pdf to word: header, footer, page numbers', 'pdf-to-word', [running_pages()], word_running)
    def word_form(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1]))
        t = d.element.body.xml; assert 'Ayesha Khan' in t and '\u2612' in d.tables[0].rows[1].cells[1].text
    def filled_form():
        o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(595, 842)); f = c.acroForm; c.drawString(60, 750, 'Name:'); f.textfield(name='n', value='Ayesha Khan', x=140, y=742, width=200, height=18)
        c.drawString(60, 720, 'Agree:'); f.checkbox(name='a', checked=True, x=140, y=715, size=14); c.save(); return upload('form.pdf', o.getvalue())
    test('pdf to word: filled form values', 'pdf-to-word', [filled_form()], word_form)
    def word_order(pg):
        pg.wait_for_selector('.go:not([disabled])', timeout=180000); d = Document(io.BytesIO(result(pg)[1])); t = ' '.join(x.text for x in d.paragraphs)
        assert -1 < t.find('Alpha') < t.find('Bravo') < t.find('Charlie') < t.find('Delta'), t[:200]
    def scanned_book():
        from PIL import Image, ImageDraw, ImageFont
        from reportlab.lib.utils import ImageReader
        o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(595, 842)); f = ImageFont.load_default(size=40)
        for name in ['Alpha', 'Bravo', 'Charlie', 'Delta']:
            im = Image.new('RGB', (1654, 2339), 'white'); g = ImageDraw.Draw(im)
            for i in range(8): g.text((150, 200 + i * 60), f'{name} chapter line number {i} of the scanned book.', font=f, fill='black')
            b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0); c.drawImage(ImageReader(b), 0, 0, 595, 842); c.showPage()
        c.save(); return upload('book.pdf', o.getvalue())
    test('pdf to word: several scanned pages stay in order', 'pdf-to-word', [scanned_book()], word_order)
    def word_grid(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1])); t = d.tables[0]
        assert 'research and final review' in t.rows[1].cells[1].text and t.rows[0].cells[0]._tc is t.rows[0].cells[1]._tc, [c.text for r in t.rows for c in r.cells]
        assert any(str(r.font.color.rgb) == 'CC0000' for p in d.paragraphs for r in p.runs if r.font.color and r.font.color.type)
    def ruled():
        from reportlab.platypus import SimpleDocTemplate, Table, Paragraph
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib import colors
        S = getSampleStyleSheet()['BodyText']; o = io.BytesIO()
        t = Table([['Summary', ''], ['Design', Paragraph('Full redesign of the customer portal including research and final review with the whole team.', S)], ['Hosting', 'Annual']], colWidths=[90, 220], style=[('GRID', (0, 0), (-1, -1), 1, colors.black), ('SPAN', (0, 0), (1, 0))])
        SimpleDocTemplate(o, pagesize=(595, 842)).build([Paragraph('Note <font color="#cc0000">red words</font> here.', S), t]); return upload('ruled.pdf', o.getvalue())
    test('pdf to word: ruled table, merged cell, text colour', 'pdf-to-word', [ruled()], word_grid)
    def excel_values(pg):
        pg.wait_for_selector('.go:not([disabled])'); from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(result(pg)[1])); rows = [list(r) for r in wb.active.iter_rows(values_only=True)]
        assert len(wb.sheetnames) == 1 and ['00123', 'Design work', 1250.5, -300] in rows and ['4111111111111111111', 'Card', 101, 49900] in rows, rows
        assert sum(r[0] == 'Code' for r in rows) == 1, rows
    def money_pages():
        o = io.BytesIO(); c = canvas.Canvas(o, pagesize=(595, 842))
        for page, row in enumerate([('00123', 'Design work', '$1,250.50', '(300.00)'), ('4111111111111111111', 'Card', '101.00', '49,900.00')]):
            c.setFont('Helvetica', 10)
            for x, t in zip([60, 200, 330, 450], ['Code', 'Details', 'Debit', 'Balance']): c.drawString(x, 790, t)
            for x, t in zip([60, 200, 330, 450], row): c.drawString(x, 770, t)
            c.showPage()
        c.save(); return upload('money.pdf', o.getvalue())
    test('pdf to excel: exact values, one table across pages', 'pdf-to-excel', [money_pages()], excel_values)
    def word_shape(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1])); by = {x.text[:5]: x for x in d.paragraphs if x.text}
        assert by['Title'].alignment == 1 and by['Right'].alignment == 2 and by['Justi'].alignment == 3, [(x.text[:10], x.alignment) for x in d.paragraphs]
        assert sum(x._p.pPr.numPr is not None for x in d.paragraphs if x._p.pPr is not None) == 3 and by['Justi'].paragraph_format.space_before
    def shaped():
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import ParagraphStyle
        P = lambda t, a=0, **k: Paragraph(t, ParagraphStyle('s', fontName='Times-Roman', fontSize=12, leading=15, alignment=a), **k)
        o = io.BytesIO(); story = [P('Title of the letter', 1), Spacer(1, 12), P('Right side date', 2), Spacer(1, 12), P('Justified text of the agreement that runs over several full lines. ' * 6, 4), Spacer(1, 12)]
        story += [P(t, bulletText='\u2022') for t in ['First point', 'Second point', 'Third point']]
        SimpleDocTemplate(o, pagesize=(595, 842)).build(story); return upload('shape.pdf', o.getvalue())
    test('pdf to word: alignment, spacing and bullet list', 'pdf-to-word', [shaped()], word_shape)
    # Chromium keeps the letters of Arabic clusters in /ActualText, which the engine has to honour.
    ARABIC = [['الاسم', 'الرسوم'], ['المجموع', '5,250'], ['الطالب', '1,500']]
    def arabic_pdf():
        g = ctx.new_page(); g.set_content('<html dir=rtl><meta charset=utf-8><body style="font:16px DejaVu Sans"><p>يعرض هذا التقرير أهم الإنجازات خلال العام الماضي.</p><table border=1 cellpadding=6 style="border-collapse:collapse;width:100%">' + ''.join(f'<tr><td>{a}</td><td>{b}</td></tr>' for a, b in ARABIC) + '</table>')
        data = g.pdf(); g.close(); return upload('ar.pdf', data)
    def word_arabic(pg):
        pg.wait_for_selector('.go:not([disabled])'); d = Document(io.BytesIO(result(pg)[1])); xml = d.element.xml
        assert 'يعرض هذا التقرير أهم الإنجازات خلال العام الماضي.' in [p.text for p in d.paragraphs], [p.text for p in d.paragraphs]
        assert [[c.text for c in r.cells] for r in d.tables[0].rows] == ARABIC, [[c.text for c in r.cells] for r in d.tables[0].rows]
        assert '<w:bidi/>' in xml and '<w:bidiVisual/>' in xml
    test('pdf to word: Arabic text, right-to-left table, numbers', 'pdf-to-word', [arabic_pdf()], word_arabic)
    # A long full-width listing must not hide the two columns below it.
    def below_pdf():
        g = ctx.new_page(); line = 'mov eax, ebx  // ' + 'load the value from the trace activation record ' * 2
        g.set_content('<body style="font:11px serif;margin:0"><pre style="font-size:9px">' + '\n'.join([line] * 40) + '</pre><div style="columns:2;column-gap:30px;height:300px;column-fill:auto">' + '<p style="margin:0">' + 'The compiler records each trace and then checks that the guards still hold for later runs. ' * 30 + '</p></div>')
        data = g.pdf(format='A4', margin={'top': '40px', 'left': '40px', 'right': '40px', 'bottom': '40px'}); g.close(); return upload('below.pdf', data)
    def word_below(pg):
        pg.wait_for_selector('.go:not([disabled])'); xml = Document(io.BytesIO(result(pg)[1])).element.xml
        assert 'w:num="2"' in xml, 'no two-column section'
    # Word to PDF: real text, Word's page breaks, header, page numbers and right-to-left tables.
    def w2p_docx():
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement
        d = Document(); sec = d.sections[0]; sec.header.paragraphs[0].text = 'Quarterly header'
        d.add_heading('First page', 1); d.add_paragraph('Alpha paragraph with a total of 5,250 rupees.'); d.add_page_break(); d.add_heading('Second page', 1)
        p = d.add_paragraph(); p._p.get_or_add_pPr().append(OxmlElement('w:bidi')); r = p.add_run('پاکستان کی تعلیمی رپورٹ'); r._r.get_or_add_rPr().append(OxmlElement('w:rtl'))
        out = io.BytesIO(); d.save(out); return upload('w.docx', out.getvalue())
    def w2p_check(pg):
        pg.wait_for_selector('.go:not([disabled])'); name, data = result(pg)[:2]; assert name == 'w.pdf', name; r = PdfReader(io.BytesIO(data)); pages = [x.extract_text() for x in r.pages]
        assert len(pages) == 2, len(pages)
        assert 'Quarterly header' in pages[0] and 'Quarterly header' in pages[1] and '5,250' in pages[0] and 'Second page' in pages[1], pages
        assert b'ActualText' in r.pages[1].get_contents().get_data(), 'right-to-left text has no ActualText'
    test('word to pdf: selectable text, page break, header, Urdu', 'word-to-pdf', [w2p_docx()], w2p_check)
    def w2p_bad(pg):
        pg.wait_for_selector('.go:not([disabled])'); pg.click('.go'); pg.wait_for_function("document.body.innerText.includes('Could not finish')")
    test('word to pdf: damaged file gives a message', 'word-to-pdf', [upload('bad.docx', b'PK\x03\x04 broken')], w2p_bad)
    test('pdf to word: two columns below a full-width block', 'pdf-to-word', [below_pdf()], word_below)
    def rejected(pg): pg.wait_for_function("document.querySelector('.msg').textContent.includes('damaged')")
    test('rejects fake pdf', 'merge', [upload('f.pdf', b'hello')], rejected)
    def cancel_kills(pg):
        pg.goto('http://site.test/merge-pdf'); pg.wait_for_timeout(300)
        pg.evaluate("()=>{window.Worker=class{postMessage(){}terminate(){window.killed=1}}}")
        pg.set_input_files('input[type=file]', [pdf('A', 1), pdf('B', 1)]); pg.wait_for_selector('.go:not([disabled])'); pg.click('.go'); pg.click('[data-a=cancel]'); assert pg.evaluate('window.killed') == 1 and pg.is_visible('.go')
    test('cancel stops worker', 'merge', [pdf('A', 1), pdf('B', 1)], cancel_kills)
    def big(pg): pg.wait_for_selector('.go:not([disabled])'); assert len(PdfReader(io.BytesIO(result(pg)[1])).pages) == 1200
    test('60 files, 1200 pages', 'merge', [pdf(f'F{i}', 20) for i in range(60)], big)
outside = [u for u in outside if 'onnxruntime-web' not in u]  # background remover model runtime, as on the old page
if outside: failed.append('outside requests'); print('FAIL outside requests', outside[:5])
print('failed:', failed); sys.exit(1 if failed else 0)
