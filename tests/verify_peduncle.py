"""Check a visible tail-root bend while leaving broad torso rigid for both directions."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page()
 page.set_content('<canvas></canvas>')
 source=(root/'engine.js').read_text().replace('window.Aquarium=Aquarium;', 'window.fishTailWeight=fishTailWeight;window.Aquarium=Aquarium;')
 page.add_script_tag(content=source)
 for head,rt in ((1,.20),(-1,.80)):
  out=page.evaluate('''({head,root})=>{const w=window.fishTailWeight; const s=head>0?Math.min(.37,root+.14):Math.max(.63,root-.14);const middle=(s+root)/2; const far=head>0?.08:.92;const body=head>0?.52:.48;return {start:w(s,root,head),mid:w(middle,root,head),root:w(root,root,head),fin:w(far,root,head),body:w(body,root,head)}}''',{'head':head,'root':rt})
  print('head=',head,out)
  assert out['start']==0 and out['body']==0
  assert .20<=out['mid']<=.28, out
  assert .47<=out['root']<=.49, out
  assert out['fin']>out['root'],out
 # Both GPU and Canvas use precisely matching weight coefficients and joint span.
 s=(root/'engine.js').read_text()
 assert 'joint*(.48+.52*fin)' in s
 assert 'float eased=joint*(.48+.52*fin)' in s
 assert 'root+.14' in s and 'uTailRoot+.14' in s
 b.close()
print('PASS: tail junction visibly bends without broad-torso deformation')
