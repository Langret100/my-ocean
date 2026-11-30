"""Single-pellet consumption and fish escape regression."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1280,'height':720}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 html=re.sub(r'<script[^>]*src="[^"]+"[^>]*></script>','',(root/'index.html').read_text());page.set_content(html)
 for name in ['vision.js','kelp-assets.js','kelp.js','engine.js','demo.js','app.js']:page.add_script_tag(content=(root/name).read_text())
 page.wait_for_timeout(500)
 r=page.evaluate('''()=>{const a=window.AquaApp.aqua;for(const e of a.items.filter(e=>e.data.type==='fish')){e.entry=null;e.alpha=1;e.x=440;e.y=500;e.zoom=1;e.vx=0;e.vy=0}const f=a.feed(900,510);return {foods:a.foods.length,targeted:f.fish.length,noneMoreThan5:f.fish.length<=5}}''')
 print('FEED_SETUP',r);assert r['foods']==1 and r['targeted']>0 and r['noneMoreThan5']
 r=page.evaluate('''()=>{const a=window.AquaApp.aqua,f=a.foods[0],e=f.fish[0];e.x=f.x-(e.data.features.head||1)*(e.face||1)*e.w*e.zoom*.40;e.y=f.y+e.h*e.zoom*.04;a.updateFood(.016);return {hearts:a.hearts.length,consumed:f.consumed,foods:a.foods.length,remainingChasers:a.items.filter(z=>z.feedTarget===f).length,retreat:e.dashUntil>a.time}}''')
 print('FEED_CONSUME',r);assert r['hearts']==1 and r['consumed'] and r['foods']==0 and r['remainingChasers']==0 and r['retreat']
 r=page.evaluate('''()=>{const a=window.AquaApp.aqua;for(const e of a.items.filter(e=>e.data.type==='fish'))e.nextBreath=a.time-1;a.updateFood(.016);return {mouthBubbles:a.bubbles.filter(b=>b.mouth).length}}''')
 print('BREATH',r);assert r['mouthBubbles']>=2
 assert not errors,errors
 b.close()
print('PASS feeding / disappears / disengages / retreat / hearts / breathing')
