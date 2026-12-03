from playwright.sync_api import sync_playwright
from pathlib import Path
import re
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader']);page=b.new_page(viewport={'width':1280,'height':720});errs=[]
 page.on('pageerror',lambda e: errs.append(str(e)))
 html=(root/'index.html').read_text();html=re.sub(r'<script[^>]*src="[^"]+"[^>]*></script>','',html)
 page.set_content(html)
 for name in ['vision.js','kelp-assets.js','kelp.js','engine.js','demo.js','app.js']:
  page.add_script_tag(content=(root/name).read_text())
 page.wait_for_timeout(1300)
 result=page.evaluate('''()=>{const a=window.AquaApp?.aqua;return {initialized:!!a,items:a?.items?.length,mode:a?.renderer?.mode||'WebGL',fps:a?.fps,worker:typeof Vision}}''')
 print('APP',result,'ERRORS',errs[:5]);assert result['initialized'] and result['items']==3 and not errs
 # Stress entity cap using the demo factory, no server needed.
 count=page.evaluate('''()=>{const a=window.AquaApp.aqua;for(let i=0;i<55;i++){let d=Demo.draw('fish',i%3,true);d.type='fish';a.add(d,true)}return {count:a.items.length,queue:a.queue.length,widths:a.items.filter(e=>e.data.type==='fish').map(e=>e.w)}}''')
 print('CAP',str(count)[:400]);assert count['count']==50 and max(count['widths'])<=147.01
 b.close()
