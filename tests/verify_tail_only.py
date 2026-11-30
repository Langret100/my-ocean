"""Pixel regression: for either head orientation, fish torso must remain still.
Tests actual Canvas renderer rather than just checking animation arithmetic.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,io
from PIL import Image, ImageChops
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page()
 page.set_content('<canvas id="life"></canvas>')
 for f in ['vision.js','demo.js','engine.js']:
  script=(root/f).read_text()
  if f=='engine.js': script=script.replace('window.Aquarium=Aquarium;', 'window.CanvasRenderer=CanvasRenderer;window.Aquarium=Aquarium;')
  page.add_script_tag(content=script)
 for head in [1,-1]:
  frames=page.evaluate('''async head=>{const d=Demo.draw('fish',0),im=new Image();im.src=d.image;await im.decode();d.features={...d.features,head,tailRoot:head===1?.20:.80};const cv=document.getElementById('life'),r=new CanvasRenderer(cv);const e={img:im,data:d,w:300,h:165,x:680,y:460,zoom:1,face:1,angle:0,alpha:1,seed:0,vx:90,vy:0};return [0,.4,.8].map(t=>{r.draw([e],t);return cv.toDataURL('image/png').split(',')[1]})}''',head)
  ims=[Image.open(io.BytesIO(base64.b64decode(f))).convert('RGBA') for f in frames]
  # Canvas is rendered at 0.75 scale; x=680 -> 510. width=300 ->225; left=397, right=622.
  left,right=int((680-150)*.75),int((680+150)*.75)
  rootx=int((680-150+300*(.20 if head==1 else .80))*.75)
  bbox=(left,int((460-90)*.75),right,int((460+90)*.75))
  dif=ImageChops.difference(ims[0],ims[1]).convert('RGB')
  from PIL import ImageStat
  body=(rootx+int(300*.155*.75),bbox[1],right,bbox[3]) if head==1 else (left,bbox[1],rootx-int(300*.155*.75),bbox[3])
  tail=(left,bbox[1],rootx-int(300*.155*.75),bbox[3]) if head==1 else (rootx+int(300*.155*.75),bbox[1],right,bbox[3])
  def changed(box):
   im=dif.crop(box)
   return sum(1 for px in im.getdata() if max(px)>6)
  b,t=changed(body),changed(tail)
  print(f'head={head} body_changed={b}, tail_changed={t}, tail_root={rootx}')
  assert b<=15,(head,b) # subpixel seam antialiasing
  assert t>20,(head,t)
 browser.close()
print('PASS tail-only pixel animation both directions')
