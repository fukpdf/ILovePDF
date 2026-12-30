"""Bookmarks must survive merge, reorder/remove and split. Needs playwright, reportlab, pypdf."""
import io,os,sys,zipfile
from playwright.sync_api import sync_playwright
from reportlab.pdfgen import canvas
from pypdf import PdfReader
ROOT=os.path.join(os.path.dirname(__file__),'..','..','public')
def pdf(tag,n):
    o=io.BytesIO();c=canvas.Canvas(o)
    for i in range(n):
        c.drawString(100,600,f'{tag}{i+1}');c.bookmarkPage(f'p{i}')
        c.addOutlineEntry(f'{tag} باب {i+1}' if i else f'{tag} Chapter 1',f'p{i}',level=0 if i%2==0 else 1);c.showPage()
    c.save();return o.getvalue()
def serve(r):
    f=ROOT+r.request.url.split('site.test',1)[1].split('?')[0]
    if f.endswith('/x'):return r.fulfill(body='<p>',content_type='text/html')
    r.fulfill(body=open(f,'rb').read(),content_type='application/wasm' if f.endswith('.wasm') else 'text/javascript')
def marks(b):
    r=PdfReader(io.BytesIO(b))
    def walk(l,d=0):
        for x in l:
            if isinstance(x,list):yield from walk(x,d+1)
            else:yield (d,x.title,r.get_destination_page_number(x)+1)
    return len(r.pages),list(walk(r.outline))
JS='''async([w,msg,files])=>{const F=files.map(f=>new File([new Uint8Array(f)],'a.pdf'));
 if(w==='merge')msg.files=F;else msg.data=F[0];
 return await new Promise(res=>{const k=new Worker('/shell/'+w+'-worker.js');k.onmessage=e=>{if(e.data.out)res(Array.from(e.data.out));if(e.data.error)res(e.data.error)};k.postMessage(msg)})}'''
with sync_playwright() as p:
    pg=p.chromium.launch().new_page();pg.context.route('**/*',serve);pg.on('console',lambda m:print('console',m.text));pg.goto('http://site.test/x')
    run=lambda w,m,*f:bytes(pg.evaluate(JS,[w,m,[list(x) for x in f]]))
    a,b=pdf('A',4),pdf('B',3)
    t=lambda b:[(x,p) for _,x,p in marks(b)[1]]
    A,B=t(a),t(b)
    assert t(run('merge',{'rot':[0,90]},a,b))==A+[(x,p+4) for x,p in B]
    assert [p for _,p in t(run('split',{'sel':[3,0,1]},a))]==[2,3,1,1]
    z=zipfile.ZipFile(io.BytesIO(run('split',{'sel':[0,1,2,3],'groups':[[0,1],[2,3]]},a)))
    assert [t(z.read(n)) for n in z.namelist()]==[A[:2],[(x,p-2) for x,p in A[2:]]]
    print('bookmarks OK')
