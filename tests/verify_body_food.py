"""Regression: overlapping fish body immediately consumes pellet even if mouth is away."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1280,'height':720}); errors=[]
 page.on('pageerror',lambda error:errors.append(str(error)))
 page.set_content(re.sub(r'<script[^>]*src="[^"]+"[^>]*></script>','',(root/'index.html').read_text()))
 for name in ['vision.js','kelp-assets.js','kelp.js','engine.js','demo.js','app.js']:
  page.add_script_tag(content=(root/name).read_text())
 page.wait_for_timeout(200)
 result=page.evaluate('''()=>{
   const a=window.AquaApp.aqua;
   const e=a.items.find(e=>e.data.type==='fish');
   e.entry=null;e.alpha=1;e.grab=null;e.exit=null;e.zoom=1;
   e.x=830;e.y=500;e.angle=0;e.vx=0;e.vy=0;
   // Pellet at the torso's center: notably outside the mouth-only threshold.
   let f=a.feed(e.x,e.y);
   const mouth=a.fishMouth(e);
   const mouthDistance=Math.hypot(mouth.x-f.x,mouth.y-f.y);
   a.updateFood(.016);
   return {mouthDistance,bodyCollision:a.foodTouchesFish(e,{x:e.x,y:e.y}),foods:a.foods.length,consumed:f.consumed,hearts:a.hearts.length,feedCleared:e.feedTarget===null};
 }''')
 print('BODY_OVERLAP_CONSUMPTION',result)
 assert result['mouthDistance']>24 and result['bodyCollision']
 assert result['foods']==0 and result['consumed'] and result['hearts']>0 and result['feedCleared']
 assert not errors,errors
 b.close()
print('PASS: immediate pellet consumption on body overlap, even away from mouth')
