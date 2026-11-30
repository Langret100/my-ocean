from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-web-security']);page=b.new_page(viewport={'width':1280,'height':720});errs=[]
 page.on('pageerror',lambda e:errs.append(str(e)))
 html=(root/'index.html').read_text()
 assert 'grabTip' not in html and '놓으면 바다로 헤엄쳐 도망가요' not in html
 engine=(root/'engine.js').read_text()
 assert 'setLineDash' not in engine and 'Math.min(3.0,1176/' in engine
 page.set_content('<body><canvas id="water"></canvas><canvas id="life"></canvas><canvas id="front"></canvas></body>')
 for src in ['vision.js','engine.js','demo.js']:
  page.add_script_tag(content=(root/src).read_text())
 res=page.evaluate('''()=>{let a=new Aquarium({water:document.getElementById('water'),life:document.getElementById('life'),front:document.getElementById('front'),onChange:()=>{}});window.a=a;let out=[];for(let k of ['fish','octopus','crab','jelly','human','plant']){let d=Demo.draw(k,out.length);a.spawn(d,true);out.push(k)}let e=a.items[0];e.entry=null;e.alpha=1;e.img.complete&&0;let picked=a.grab(e,700,400);let z=e.grab?.targetZoom;a.releaseGrab();return {count:a.items.length,types:a.items.map(e=>e.data.type),picked,z,renderer:a.renderer.mode}}''')
 print('CHECK',res)
 assert res['count']==6 and set(res['types'])==set(['fish','octopus','crab','jelly','human','plant'])
 assert res['picked'] and 2.5<res['z']<=3.0
 assert not errs,errs
 b.close()
