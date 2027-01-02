from pathlib import Path
import json
p=Path('tmp/teo/assets')
if __name__=='__main__':
 import sys
 if 'Blender' in sys.executable:
  import struct,numpy as np
  code=Path('tools/render_east.py').read_text('utf8')
  code=code[code.index('def render'):code.index('    # Soft shallows')].replace('box=BOX, scale=SCALE','box, scale')
  code=code[:code.index('    image =')]+'    sizepx=((box[2]-box[0])*scale,(box[3]-box[1])*scale)\n    output=[]\n'+code[code.index('    for prefix'):]
  exec(code.replace('image.size','sizepx').replace('draw.polygon(list(map(tuple,tri)),tuple(tint))','output.append((tri,tint))')+'    return output')
  Path('tmp/atlas.json').write_text(json.dumps(render((p/'world3d/world.glb').read_bytes(),(1200,210,1400,410),2,(1700,898))))
 else:
  from PIL import Image,ImageDraw,ImageFont
  base=Image.open('assets/worldmap.png')
  im=base.crop((2400,420,2800,820));draw=ImageDraw.Draw(im)
  for tri,c in json.loads(Path('tmp/atlas.json').read_bytes()):draw.polygon(list(map(tuple,tri)),tuple(c))
  draw.text((190,216),'테오카틀 왕국',font=ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf',19),anchor='mm',fill='white',stroke_width=3,stroke_fill='#102433')
  grid=json.loads(Path('tmp/teo/data/world-grid.json').read_bytes())
  mask=Image.new('L',im.size);mask.putdata([255 if grid['land'][210+y//2][1200+x//2]=='D' else 0 for y in range(400) for x in range(400)])
  base.paste(im,(2400,420),mask);base.save(p/'worldmap.png')
  base.crop((2400,420,2800,820)).save('tmp/newmap.png')
