"""Real Chromium DedicatedWorker + OffscreenCanvas + transfer + PNG roundtrip.
Blob URLs simulate the script delivery because localhost is unavailable in the test sandbox.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import base64,io,sys
root=Path(__file__).resolve().parent.parent
# Real template geometry, plus shaded paint with a dark outline.
inner=Image.new('RGB',(600,600),(190,190,190));d=ImageDraw.Draw(inner);d.ellipse((145,210,500,380),fill=(155,172,184),outline=(25,25,25),width=7);d.polygon([(155,295),(80,230),(80,365)],fill=(30,40,45),outline=(20,20,20));d.ellipse((450,265,468,283),fill=(25,25,25))
if len(sys.argv)>1:inner=Image.open(sys.argv[1]).convert('RGB').crop((30,405,830,1205)).resize((600,600))
sheet=Image.new('RGB',(740,1000),(180,180,183));d=ImageDraw.Draw(sheet);d.rectangle((60,200,680,820),fill='black');sheet.paste(inner,(70,210))
for row,bits in enumerate(['11010010','10111001']):
 for j,bit in enumerate(bits):
  if bit=='1':
   x=60+620*(.15+.1*j);y=200+620*(1.068 if row else -.068);d.rectangle((x-12,y-12,x+12,y+12),fill='black')
f=io.BytesIO();sheet.save(f,format='PNG');src='data:image/png;base64,'+base64.b64encode(f.getvalue()).decode()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();page.set_content('<html></html>');page.add_script_tag(path=root/'vision.js')
 r=page.evaluate('''async ({src,vision,worker})=>{const im=new Image();im.src=src;await im.decode();const main=Vision.fromSource(im,{requireFrame:true});const url=URL.createObjectURL(new Blob([vision],{type:'text/javascript'}));const wu=URL.createObjectURL(new Blob([worker.replace("'vision.js?rev=paper-mask48'",JSON.stringify(url))],{type:'text/javascript'}));const w=new Worker(wu);try{const ask=async(id,detectOnly)=>{let bitmap=await createImageBitmap(im);return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),15000);w.onmessage=e=>{clearTimeout(timer);resolve(e.data)};w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};w.postMessage({source:bitmap,id,requireFrame:true,detectOnly},[bitmap])})};const a=await ask(1,false),d=await ask(2,true);if(a.error||!a.result||!main.result)throw Error(JSON.stringify(a));const img=await createImageBitmap(a.result.blob),c=Vision.canvas(img.width,img.height),ctx=c.getContext('2d');ctx.drawImage(img,0,0);const aa=ctx.getImageData(0,0,c.width,c.height).data,bb=main.result.canvas.getContext('2d').getImageData(0,0,c.width,c.height).data;let different=0;for(let i=0;i<aa.length;i++)if(aa[i]!==bb[i])different++;const img64=c.toDataURL();return {type:a.result.features.type,frame:!!a.frame,detectOnly:!!d.frame&&!d.result,identicalFingerprint:a.result.fingerprint===main.result.fingerprint,byteDiff:different,dimensions:[c.width,c.height],image:img64};}finally{w.terminate();URL.revokeObjectURL(url);URL.revokeObjectURL(wu)}}''',{'src':src,'vision':(root/'vision.js').read_text(),'worker':(root/'vision-worker.js').read_text()})
 assert r['frame'] and r['detectOnly'] and r['identicalFingerprint'] and r['byteDiff']==0,r
 if len(sys.argv)>1:assert r['type']=='human',r
 if len(sys.argv)>2:Path(sys.argv[2]).write_bytes(base64.b64decode(r['image'].split(',')[1]))
 r.pop('image');print('PASS real worker PNG roundtrip',r);b.close()
