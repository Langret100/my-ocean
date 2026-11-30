from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,json
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader']); page=b.new_page()
 page.set_content('<html><body><canvas id="c"></canvas></body></html>')
 page.add_script_tag(content=(root/'vision.js').read_text())
 data='data:image/png;base64,'+base64.b64encode((root/'sample-fish.png').read_bytes()).decode()
 r=page.evaluate('''async url=>{const im=new Image();im.src=url;await im.decode();let out=Vision.fromSource(im,{requireFrame:false});const c=out.result.canvas;const ctx=c.getContext('2d');const again=Vision.analyse(ctx.getImageData(0,0,c.width,c.height));return {type:out.result?.features?.type,head:out.result?.features?.head,tailRoot:out.result?.features?.tailRoot,again:{type:again.type,head:again.head,tailRoot:again.tailRoot},confidence:out.result?.features?.tailConfidence,scale:out.result?.scale}}''',data)
 assert r['type']=='fish' and r['head']==-1 and .72 <= r['tailRoot'] <= .9, r
 print('VISION_SAMPLE',json.dumps(r))
 flipped=page.evaluate('''async url=>{const im=new Image();im.src=url;await im.decode();let cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const c=cv.getContext('2d');c.translate(cv.width,0);c.scale(-1,1);c.drawImage(im,0,0);let out=Vision.fromSource(cv,{requireFrame:false});return {type:out.result?.features?.type,head:out.result?.features?.head,tailRoot:out.result?.features?.tailRoot}}''',data)
 assert flipped['type']=='fish' and flipped['head']==1 and .1<=flipped['tailRoot']<=.28,flipped
 print('VISION_FLIPPED',flipped)
 # Engine classes are in closure; smoke-test construction with canvas and assets omitted
 page.add_script_tag(content=(root/'engine.js').read_text())
 print('ENGINE_EXPOSED',page.evaluate('typeof Aquarium'))
 b.close()
