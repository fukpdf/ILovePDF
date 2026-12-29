# Word recall of PDF to Word against pdftotext, for any set of real PDFs.
import base64,os,glob,time,subprocess,re,unicodedata,mimetypes,json,sys,docx,zipfile
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public')
def serve(r):
    p=r.request.url.split('site.test',1)[1].split('?')[0]
    if p=='/': return r.fulfill(body='<html></html>',content_type='text/html')
    f=ROOT+p
    if not os.path.isfile(f): return r.fulfill(status=404,body='')
    r.fulfill(body=open(f,'rb').read(),content_type='text/javascript' if f.endswith(('.js','.mjs')) else mimetypes.guess_type(f)[0] or 'application/octet-stream')
def norm(s): return re.sub(r'[\s\-\u00ad]','',unicodedata.normalize('NFKC',s))
def score(pdf,doc):
    src=subprocess.run(['pdftotext','-raw','-enc','UTF-8',pdf,'-'],capture_output=True,timeout=60).stdout.decode('utf8','ignore')
    words=[norm(w) for w in re.sub(r'-\n','',src).split()]; words=[w for w in words if len(w)>=3 and w.isprintable()]
    z=zipfile.ZipFile(doc); x=''.join(z.read(n).decode() for n in z.namelist() if re.match(r'word/(document|header|footer)\.xml',n))
    import html
    out=norm(html.unescape(''.join(a or b for a,b in re.findall(r'<w:t[^>]*>([^<]*)</w:t>|descr="([^"]*)"',x))))
    try: docx.Document(doc)
    except Exception as e: return ('BADDOCX',0,[])
    if not words: return (None,0,[])
    miss=[w for w in words if w not in out]
    return (1-len(miss)/len(words),len(words),miss[:6])
os.makedirs('accuracy-out',exist_ok=True)
files=sys.argv[1:]
if not files: sys.exit('usage: pdf2word_accuracy.py file.pdf [...]  (needs pdftotext, python-docx, playwright)')
res={}
start=time.time()
with sync_playwright() as p:
    b=p.chromium.launch()
    for f in files:
        n=os.path.basename(f)[:-4]
        pg=b.new_page(); pg.route('http://site.test/**',serve); pg.goto('http://site.test/')
        r=pg.evaluate('''async d=>{const m=await import('/shell/pdf2word.js');const f=new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],'a.pdf');let stop=false;setTimeout(()=>stop=true,45000);
         const t=performance.now();try{const o=await Promise.race([m.convert(f,()=>stop),new Promise((_,j)=>setTimeout(j,50000,'TIMEOUT'))]);
         const u=await new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result.split(',')[1]);x.readAsDataURL(o.blob)});return {t:performance.now()-t,u,s:o.scanned}}catch(e){return {e:String(e)}}}''',base64.b64encode(open(f,'rb').read()).decode())
        pg.close()
        if 'e' in r: print(f'{n}: ERR {r["e"][:90]}'); continue
        out=f'accuracy-out/{n}.docx'; open(out,'wb').write(base64.b64decode(r['u']))
        s,c,m=score(f,out)
        if s is None or s=='BADDOCX' or s<0.99 or r['t']>8000: print(f'{n}: score={s if isinstance(s,(str,type(None))) else round(s,3)} words={c} {r["t"]/1000:.1f}s miss={m}')
        res[n]=(s,c)
t=[(s,c) for s,c in res.values() if isinstance(s,float)]
print('files',len(res),'scored',len(t),'weighted',round(sum(s*c for s,c in t)/max(1,sum(c for s,c in t)),4),'>=99%:',sum(s>=0.99 for s,c in t))
