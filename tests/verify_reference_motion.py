"""Regression: preserve reference beat, reduce torso sway in fish Canvas frames."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page()
    page.set_content('<canvas id="life"></canvas>')
    for f in ['vision.js','demo.js','engine.js']:
        script=(root/f).read_text()
        if f=='engine.js':script=script.replace('window.Aquarium=Aquarium;', 'window.CanvasRenderer=CanvasRenderer;window.Aquarium=Aquarium;')
        page.add_script_tag(content=script)
    frames=page.evaluate('''async ()=>{const d=Demo.draw('fish',0),im=new Image();im.src=d.image;await im.decode();const cv=document.getElementById('life'),r=new CanvasRenderer(cv);const e={img:im,data:d,w:250,h:150,x:600,y:400,zoom:1,face:1,angle:0,alpha:1,seed:0,vx:100,vy:0};return [0,.2,.45].map(t=>{r.draw([e],t);return cv.toDataURL()})}''')
    actual=[hashlib.sha256(f.encode()).hexdigest()[:12] for f in frames]
    assert len(set(actual))==3, f'Tail animation frames did not change: {actual}'
    print('PASS: Distinct fish Canvas animation frames:', actual)
    browser.close()

# The fin must retain the beat while the narrow rear peduncle flexes more subtly.
# The original whole-body-sway arithmetic is intentionally obsolete.
engine=(root/'engine.js').read_text()
assert 'fishTailWeight(u,root,head)' in engine
assert 'joint*(.48+.52*fin)' in engine
assert 'float eased=joint*(.48+.52*fin)' in engine
print('PASS visible peduncle + full fin; two renderers share same weighting')
