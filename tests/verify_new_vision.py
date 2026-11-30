from pathlib import Path
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright
import base64, json
root=Path(__file__).resolve().parent.parent
# Synthetic shark with a visibly fanned tail at left, eye + pointed snout at right.
def make(black=False,line=False,flip=False):
 im=Image.new('RGB',(400,400),'white');d=ImageDraw.Draw(im)
 body=[(98,190),(115,168),(170,145),(210,140),(235,111),(253,115),(254,147),(300,159),(342,177),(355,193),(346,213),(311,223),(259,230),(210,225),(174,240),(126,225),(105,207)]
 if black:d.polygon(body,fill=(4,4,5))
 else:d.polygon(body,outline=(12,18,22),width=4)
 d.line([(105,193),(62,164),(56,145),(51,207),(62,250),(70,222),(105,199)],fill=(5,5,9),width=5)
 d.ellipse((324,183,332,191),fill=(250,250,250) if black else (0,0,0))
 if line:d.line((16,331,383,332),fill=(0,0,0),width=5)
 if flip:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 return im
for nm,opt in [('shark-outline',{}),('shark-outline-line',{'line':True}),('shark-black',{'black':True}),('shark-black-line',{'black':True,'line':True}),('shark-black-flip',{'black':True,'flip':True})]:make(**opt).save(root/'tests'/(nm+'.png'))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=browser.new_page();page.set_content('<html><body></body></html>');page.add_script_tag(content=(root/'vision.js').read_text())
 for name in ['shark-outline','shark-outline-line','shark-black','shark-black-line','shark-black-flip']:
  src='data:image/png;base64,'+base64.b64encode((root/'tests'/(name+'.png')).read_bytes()).decode()
  r=page.evaluate('''async src=>{let i=new Image();i.src=src;await i.decode();let o=Vision.fromSource(i,{requireFrame:false});if(!o.result)return null;let c=o.result.canvas,g=c.getContext('2d').getImageData(0,0,c.width,c.height),dark=0,alpha=0;for(let k=0;k<g.data.length;k+=4){if(g.data[k+3]>140){alpha++;if(g.data[k]<90)dark++}}return {features:o.result.features, w:c.width,h:c.height,alpha,dark}}''',src)
  assert r is not None, f'{name}: segmentation rejected image'
  assert r['features']['type']=='fish', f'{name}: not fish: {r["features"]["type"]}'
  assert r['features']['head']==(-1 if name.endswith('flip') else 1), f'{name}: reversed heading'
  assert r['w']<320 and r['h']<190, f'{name}: crop includes lower border line'
  if 'black' in name:assert r['dark']>12000, f'{name}: black-filled body missing'
  print(name,json.dumps({k:v for k,v in r.items() if k!='features'}),{k:r['features'][k] for k in ['type','head','tailRoot','fill']})
 browser.close()
