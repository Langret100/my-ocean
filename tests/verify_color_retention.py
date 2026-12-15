from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np, base64,io,sys,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
prev=Path(sys.argv[1]) if len(sys.argv)>1 else None
Y,X=np.mgrid[0:400,0:400]
# Paper gradient + camera color cast, and optional JPEG compression.
colors={'yellow':(255,245,120),'pale_yellow':(255,252,204),'pale_blue':(207,231,247),'pale_pink':(248,213,225),'gray':(166,166,166),'light_gray':(211,211,211),'black':(30,30,30),'skin':(235,181,128)}
def scene(rgb,outline=True,shadow=False,jpeg=False):
 im=Image.new('RGB',(400,400),'white'); d=ImageDraw.Draw(im)
 if rgb is not None:d.ellipse((90,120,310,280),fill=rgb,outline=(30,30,30) if outline else None,width=3)
 if shadow:
  g=.89-.30*(1-X/399)*(Y/399)**2-.055*Y/399
  im=Image.fromarray(np.uint8(np.clip(np.asarray(im)*g[:,:,None]*np.array([1.0,.98,.95]),0,255)))
 f=io.BytesIO();im.save(f,format='JPEG' if jpeg else 'PNG',**({'quality':78} if jpeg else {}));return 'data:image/'+('jpeg' if jpeg else 'png')+';base64,'+base64.b64encode(f.getvalue()).decode()
js='''async src=>{let im=new Image();im.src=src;await im.decode();let c=Vision.canvas(400,400),ctx=c.getContext('2d');ctx.drawImage(im,0,0,400,400);let r=Vision.segment(ctx.getImageData(0,0,400,400));if(!r)return null;let o=r.canvas,w=o.width,h=o.height,g=o.getContext('2d').getImageData(0,0,w,h).data;let opaque=0,n=0,rs=[0,0,0],bg=0,bn=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let k=(y*w+x)*4;if(Math.abs(x-w/2)<w*.27&&Math.abs(y-h/2)<h*.27){n++;if(g[k+3]>=230){opaque++;for(let c=0;c<3;c++)rs[c]+=g[k+c];}}if((x<5||x>w-6)&&(y<5||y>h-6)){bn++;if(g[k+3]>30)bg++;}}return {w,h,coverage:opaque/n,rgb:rs.map(v=>Math.round(v/Math.max(1,opaque))),corner:bg/bn};}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); pages={}
 for name,path in [('new',root/'vision.js')]+([('old',prev)] if prev else []):
  page=b.new_page();page.set_content('<html></html>');page.add_script_tag(path=path);pages[name]=page
 for name,rgb in colors.items():
  for shadow in [False,True]:
   src=scene(rgb,shadow=shadow,jpeg=shadow);results={k:page.evaluate(js,src) for k,page in pages.items()};r=results['new']; print(name,'shadow' if shadow else 'plain',json.dumps(results),flush=True)
   assert r and r['coverage']>=.95 and r['corner']<.05 and max(abs(a-b) for a,b in zip(r['rgb'],rgb))<=22,(name,results)
 for name,rgb in [('outline_only',(255,255,255)),('blank',None)]:
  for shadow in [False,True]:
   src=scene(rgb,shadow=shadow,jpeg=shadow);r=pages['new'].evaluate(js,src);print(name,shadow,r,flush=True)
   if name=='blank':assert r is None
   else:assert r and r['coverage']<.02
 for name in ['pale_yellow','pale_blue','gray','black']:
  src=scene(colors[name],outline=False,shadow=True,jpeg=True);r=pages['new'].evaluate(js,src);print('no_outline',name,r,flush=True);assert r and r['coverage']>=.95
 b.close()
