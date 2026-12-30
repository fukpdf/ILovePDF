# Urdu / Arabic / mixed / RTL-table checks for PDF to Word. Sources are generated, so the exact text is known.
# Needs playwright, python-docx, LibreOffice, pdftoppm, Noto Naskh Arabic and Noto Nastaliq Urdu installed.
# usage: pdf2word_rtl.py [outdir] [extra.pdf ...]
import base64,os,re,sys,subprocess,unicodedata,mimetypes,json,docx
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public')
OUT=sys.argv[1] if len(sys.argv)>1 else 'rtl-out'; os.makedirs(OUT,exist_ok=True)
NASKH="'Noto Naskh Arabic','Liberation Serif'"; NAST="'Noto Nastaliq Urdu','Liberation Serif'"
def P(t,c=''): return ('p',t,c)
CASES={
 'urdu':(NASKH,[('h1','پاکستان کی تعلیمی رپورٹ',''),P('یہ رپورٹ ملک کے اسکولوں میں تعلیم کی موجودہ صورتحال کے بارے میں ہے۔ اس میں طلبہ کی تعداد، اساتذہ کی کمی اور عمارتوں کی حالت کا جائزہ لیا گیا ہے۔'),
   P('گزشتہ پانچ سالوں میں داخلوں میں اضافہ ہوا ہے، لیکن بہت سے دیہی علاقوں میں بچے اب بھی اسکول سے باہر ہیں۔ حکومت کو اس مسئلے پر فوری توجہ دینی چاہیے۔'),('h2','اہم سفارشات',''),P('ہر ضلع میں کم از کم ایک نیا ہائی اسکول قائم کیا جائے۔'),P('اساتذہ کی تربیت کے لیے سالانہ پروگرام شروع ہو۔')]),
 'urdu_nastaliq':(NAST,[('h1','اردو زبان',''),P('اردو پاکستان کی قومی زبان ہے۔ یہ برصغیر کے کروڑوں لوگ بولتے اور سمجھتے ہیں۔'),P('اس کا ادب بہت وسیع ہے اور اس میں شاعری، افسانہ اور ناول شامل ہیں۔')]),
 'arabic':(NASKH,[('h1','التقرير السنوي',''),P('يعرض هذا التقرير أهم الإنجازات التي حققتها المؤسسة خلال العام الماضي، بالإضافة إلى الخطط المستقبلية للتوسع في الأسواق الجديدة.'),
   P('ارتفعت الإيرادات بنسبة كبيرة، وزاد عدد العملاء بشكل ملحوظ. لا يزال أمامنا الكثير من العمل لتحسين الخدمات.'),('h2','الأهداف القادمة',''),P('تطوير الموقع الإلكتروني وتحسين تجربة المستخدم.')]),
 'mixed':(NASKH,[('h1','Software کی تنصیب',''),P('اپنے کمپیوٹر پر Microsoft Word کھولیں اور File مینو سے Save As کا انتخاب کریں۔'),P('نیا ورژن 2.5 بروز 15 مارچ 2026 کو جاری ہوا، اور اس کی قیمت Rs. 4,500 ہے۔'),P('مزید معلومات کے لیے info@example.com پر رابطہ کریں (دفتر کے اوقات 9:00 سے 17:00 تک)۔'),('en','The English paragraph below stays left to right, with a few words in Urdu such as کتاب and قلم inside it.','')]),
 'table':(NASKH,[('h1','فیس کا شیڈول',''),P('درج ذیل جدول میں ہر جماعت کی ماہانہ فیس درج ہے۔'),('table',[['نمبر','جماعت','طلبہ','فیس (روپے)'],['1','پہلی','35','1,500'],['2','دوسری','42','1,750'],['3','تیسری','28','2,000'],['','کل','105','5,250']],''),P('آخری تاریخ: 10/01/2027 (تاخیر پر 5% جرمانہ)۔')]),
}
def html(font,blocks):
    b=[]
    for tag,t,_ in blocks:
        if tag=='table': b.append('<table>'+''.join('<tr>'+''.join(f'<td>{c}</td>' for c in r)+'</tr>' for r in t)+'</table>')
        elif tag=='en': b.append(f'<p dir="ltr" style="text-align:left">{t}</p>')
        else: b.append(f'<{tag}>{t}</{tag}>')
    return f'<html dir="rtl"><meta charset="utf-8"><style>@page{{size:A4;margin:22mm}}body{{font-family:{font};font-size:13pt;line-height:1.9;margin:0}}h1{{font-size:22pt;text-align:center}}h2{{font-size:16pt}}p{{text-align:justify}}table{{width:100%;border-collapse:collapse}}td{{border:1px solid #444;padding:4px 8px;text-align:right}}</style>'+''.join(b)
def norm(s): return re.sub(r'\s+',' ',re.sub('[\u200b-\u200f\u202a-\u202e\u2066-\u2069]','',unicodedata.normalize('NFKC',s))).strip()
def serve(r):
    p=r.request.url.split('site.test',1)[1].split('?')[0]
    if p=='/': return r.fulfill(body='<html></html>',content_type='text/html')
    f=ROOT+p
    if not os.path.isfile(f): return r.fulfill(status=404,body='')
    r.fulfill(body=open(f,'rb').read(),content_type='text/javascript' if f.endswith(('.js','.mjs')) else mimetypes.guess_type(f)[0] or 'application/octet-stream')
def pages(f): return int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo',f],capture_output=True,text=True).stdout).group(1))
# Second producer: the same content written as a Word file and exported by LibreOffice (what office users do).
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.shared import Pt
def el(parent,tag,**a):
    e=OxmlElement('w:'+tag)
    for k,v in a.items(): e.set(qn('w:'+k),v)
    parent.append(e); return e
def write(par,text,font,size,rtl=True,jc=None,bold=False):
    pp=par._p.get_or_add_pPr()
    if rtl: el(pp,'bidi')
    if jc: el(pp,'jc',val=jc)
    for piece in re.findall(r'[\u0600-\u06ff][\u0600-\u06ff ]*|[^\u0600-\u06ff]+',text) if rtl else [text]:
        r=par.add_run(piece); rp=r._r.get_or_add_rPr(); el(rp,'rFonts',ascii='Liberation Serif',hAnsi='Liberation Serif',cs=font)
        if bold: el(rp,'b'); el(rp,'bCs')
        el(rp,'sz',val=str(size*2)); el(rp,'szCs',val=str(size*2))
        if re.match(r'[\u0600-\u06ff]',piece) or (rtl and not re.search('[A-Za-z0-9.,:/%]',piece)): el(rp,'rtl')
def office(n,font,blocks):
    d=docx.Document()
    for tag,t,_ in blocks:
        if tag=='table':
            tb=d.add_table(rows=len(t),cols=len(t[0])); tb.style='Table Grid'; el(tb._tbl.tblPr,'bidiVisual')
            for i,row in enumerate(t):
                for j,c in enumerate(row): write(tb.cell(i,j).paragraphs[0],c,font,13)
        else: write(d.add_paragraph(),t,font,{'h1':22,'h2':16}.get(tag,13),tag!='en','center' if tag=='h1' else 'both' if tag=='p' else None,tag[0]=='h')
    d.save(f'{OUT}/{n}.src.docx')
    os.makedirs(f'{OUT}/lo',exist_ok=True)
    subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir',f'{OUT}/lo',f'{OUT}/{n}.src.docx'],capture_output=True,timeout=200)
    os.replace(f'{OUT}/lo/{n}.src.pdf',f'{OUT}/{n}_office.pdf')
files=[]
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page()
    for n,(font,blocks) in CASES.items():
        g.set_content(html(font,blocks)); g.evaluate('document.fonts.ready'); g.pdf(path=f'{OUT}/{n}.pdf',prefer_css_page_size=True); files.append((n,f'{OUT}/{n}.pdf',blocks))
        office(n,'Noto Nastaliq Urdu' if font==NAST else 'Noto Naskh Arabic',blocks); files.append((n+'_office',f'{OUT}/{n}_office.pdf',blocks))
    files+=[(os.path.basename(f)[:-4],f,None) for f in sys.argv[2:]]
    for n,f,blocks in files:
        pg=b.new_page(); pg.route('http://site.test/**',serve); pg.goto('http://site.test/')
        u,t=pg.evaluate('''async d=>{const m=await import('/shell/pdf2word.js');const t=performance.now();const o=await m.convert(new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],'a.pdf'),()=>false);
          return [await new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result.split(',')[1]);x.readAsDataURL(o.blob)}),(performance.now()-t)/1000]}''',base64.b64encode(open(f,'rb').read()).decode()); pg.close()
        d=f'{OUT}/{n}.docx'; open(d,'wb').write(base64.b64decode(u))
        subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir',f'{OUT}/word',d],capture_output=True,timeout=200)
        info=f'{n}: pages {pages(f)} -> {pages(f"{OUT}/word/{n}.pdf")}, {t:.1f}s'
        if blocks:
            doc=docx.Document(d); paras=[norm(''.join(x.text or '' for x in e.iter() if x.tag.endswith('}t'))) for e in doc.element.body.iter() if e.tag.endswith('}p')]
            want=[norm(c) for tag,t,_ in blocks for c in (sum(t,[]) if tag=='table' else [t]) if c]
            hit=[w for w in want if any(w in q for q in paras)]
            words=[w for x in want for w in x.split()]; got=set(' '.join(paras).split())
            info+=f', exact blocks {len(hit)}/{len(want)}, words {sum(w in got for w in words)}/{len(words)}, tables {len(doc.tables)}'
            open(f'{OUT}/{n}.txt','w').write('\n'.join(x for x in paras if x)+'\n-- missing --\n'+'\n'.join(w for w in want if w not in hit))
        print(info)
