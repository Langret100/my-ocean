"""Browser pointer UX: tap empty water -> pellet; hold fish -> grab; hold empty -> no pellet."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1280,'height':720});err=[];page.on('pageerror',lambda e:err.append(str(e)))
 html=re.sub(r'<script[^>]*src="[^"]+"[^>]*></script>','',(root/'index.html').read_text());page.set_content(html);page.add_style_tag(content=(root/'style.css').read_text())
 for name in ['vision.js','kelp-assets.js','kelp.js','engine.js','demo.js','app.js']:page.add_script_tag(content=(root/name).read_text())
 page.wait_for_timeout(200)
 page.evaluate('''()=>{const a=window.AquaApp.aqua;window.feedCalls=0;const old=a.feed.bind(a);a.feed=(...v)=>{window.feedCalls++;return old(...v)}}''')
 # move all fish away from center, disable movement for the tap duration
 page.evaluate('''()=>{const a=window.AquaApp.aqua;for(const e of a.items){e.entry=null;e.x=350;e.y=350;e.tx=350;e.ty=350;e.alpha=1;e.vx=0;e.vy=0}}''')
 stage=page.locator('#stage');r=stage.bounding_box();x=r['x']+r['width']*.7;y=r['y']+r['height']*.6
 page.mouse.click(x,y,delay=80)
 n=page.evaluate('window.feedCalls');print('SHORT_EMPTY_FEED',n);assert n==1
 page.mouse.move(x+60,y);page.mouse.down();page.wait_for_timeout(490);page.mouse.up()
 n2=page.evaluate('window.feedCalls');print('LONG_EMPTY_NO_FEED',n2);assert n2==1
 # disable other fish from possible overlapping pick target and move one fish centrally
 page.evaluate('''()=>{const a=window.AquaApp.aqua;for(let i=0;i<a.items.length;i++){const e=a.items[i];e.entry=null;e.x=i===0?960:240;e.y=i===0?510:310;e.tx=e.x;e.ty=e.y;e.vx=e.vy=0;e.alpha=1;e.zoom=1;}}''')
 cx=r['x']+r['width']*.5;cy=r['y']+r['height']*(510/1080)
 page.mouse.move(cx,cy);page.mouse.down();page.wait_for_timeout(520)
 z=page.evaluate('''()=>({held:!!window.AquaApp.aqua.held,grab:!!window.AquaApp.aqua.items[0].grab,feedCalls:window.feedCalls})''');print('FISH_HOLD',z)
 assert z['held'] and z['grab'] and z['feedCalls']==1,z
 page.mouse.up();page.wait_for_timeout(60)
 released=page.evaluate('!window.AquaApp.aqua.held');print('RELEASED',released);assert released
 assert not err,err
 b.close()
print('PASS input duration priority / fish grab / feeding')
