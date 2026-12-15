from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,io,sys
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();page.set_content('<canvas id="life"></canvas>')
 page.add_script_tag(path=root/'vision.js');page.add_script_tag(path=root/'demo.js')
 for name,path in [('new',root/'engine.js')]+([('old',Path(sys.argv[1]))] if len(sys.argv)>1 else []):
  page.add_script_tag(content=path.read_text().replace('window.Aquarium=Aquarium;','window.CanvasRenderer=CanvasRenderer;window.Aquarium=Aquarium;'))
  frames=page.evaluate('''async ()=>{const d=Demo.draw('human',0),im=new Image();im.src=d.image;await im.decode();const cv=document.getElementById('life'),r=new CanvasRenderer(cv),e={img:im,data:d,w:240,h:360,x:640,y:400,zoom:1,face:1,angle:0,alpha:1,seed:0,vx:0,vy:0};return [0,.4,.8,1.2].map(t=>{r.draw([e],t);return cv.toDataURL().split(',')[1]})}''')
  ims=[np.array(Image.open(io.BytesIO(base64.b64decode(f))).convert('RGBA')).astype(int) for f in frames]; head=(slice(165,259),slice(360,600)); lower=(slice(266,450),slice(360,600)); changes=lambda a,reg:int(np.sum(np.max(abs(a[reg]-ims[0][reg]),axis=2)>6)); h=max(changes(a,head) for a in ims[1:]); l=max(changes(a,lower) for a in ims[1:]);print(name,'head changed pixels',h,'lower changed pixels',l); 
  if name=='new':assert h==0 and l>20,(h,l)
 b.close()
