from PIL import Image,ImageDraw,ImageOps
import numpy as np
from pathlib import Path
import base64,io
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parent.parent
photo=Image.open(sys.argv[1]) if len(sys.argv)>1 else None
inner=photo.crop((30,405,830,1205)).resize((600,600)) if photo else None
def sheet(inner):
 im=Image.new('RGB',(740,1000),(180,180,183));d=ImageDraw.Draw(im);d.rectangle((60,200,680,820),fill='black');im.paste(inner,(70,210));
 for row,bits in enumerate(['11010010','10111001']):
  for j,bit in enumerate(bits):
   if bit=='1':
    x=60+620*(.15+.1*j);y=200+620*(1.068 if row else -.068);d.rectangle((x-12,y-12,x+12,y+12),fill='black')
 return im
# generate blank shadow and colored fish shadow using same gradient.
y,x=np.mgrid[0:600,0:600];g=170+20*x/600-85*(1-x/600)*(y/600)**2
blank=Image.fromarray(np.uint8(np.stack([g,g,g+3],axis=-1)))
fish=Image.new('RGB',(600,600),'white');d=ImageDraw.Draw(fish);d.ellipse((200,210,480,385),fill=(235,125,35),outline='black',width=6);d.polygon([(210,300),(110,220),(110,380)],fill=(25,28,31),outline='black',width=5);d.ellipse((421,264,440,283),fill='black');fish=Image.fromarray(np.uint8(np.asarray(fish)*np.stack([g,g,g+3],axis=-1)/255))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();page.set_content('<html></html>');page.add_script_tag(path=root/'vision.js')
 cases=[('blank_shadow',sheet(blank)),('fish_shadow',sheet(fish))]
 if photo:cases += [('actual_crop_sheet',sheet(inner)),('original',photo),('rotated',sheet(inner).rotate(9,expand=True,fillcolor=(60,60,60)))]
 for name,img in cases:
  f=io.BytesIO();img.save(f,format='PNG');src='data:image/png;base64,'+base64.b64encode(f.getvalue()).decode()
  r=page.evaluate('''async src=>{const i=new Image();i.src=src;await i.decode();const t=performance.now();let o=Vision.fromSource(i,{requireFrame:true});const ms=performance.now()-t;if(!o.result)return {frame:!!o.frame,result:false,ms};const c=o.result.canvas,d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let opaque=0,white=0,dark=0;for(let k=0;k<d.length;k+=4){if(d[k+3]>160){opaque++;if(Math.min(d[k],d[k+1],d[k+2])>220)white++;if(Math.max(d[k],d[k+1],d[k+2])<100)dark++;}}return {frame:!!o.frame,result:true,type:o.result.features.type,w:c.width,h:c.height,opaque,white,dark,ms,image:o.result.image}}''',src)
  r.pop('image',None)
  if name=='original':assert not r['frame'] and not r['result'],r
  elif name=='blank_shadow':assert r['frame'] and not r['result'],r
  else:
   assert r['frame'] and r['result'] and r['type']==('fish' if name=='fish_shadow' else 'human'),r
   assert r['white']<r['opaque']*.02 and r['dark']>1000,r
   if name!='fish_shadow':assert r['w']<190 and 260<r['h']<330,r
  print(name,r)
 b.close()
