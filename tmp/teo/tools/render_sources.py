from PIL import Image,ImageDraw,ImageFont
from tools.render_east import ROOT,render
import json,zipfile

out=ROOT/'exports/world3d'
old=zipfile.ZipFile(out/'pre-sources.zip')
cfg=json.loads((ROOT/'assets/world3d/terrain.json').read_bytes())
models=[old.read('assets/world3d/world.glb'),(ROOT/'assets/world3d/world.glb').read_bytes()]
for key,title,land,box,scale in [
    ('world','전체 월드맵',None,(0,0,1700,898),1),
    ('holy','신성교단 · 융설수','Main',(31,36,145,120),9),
    ('north','북방한계령 이북 · 사막과 오아시스','Main',(371,20,622,117),5),
    ('neutral','중립지대 · 아쿠아폰스','Neutral',(2,207,106,294),9),
    ('nav','릴마리온 · 담수 보급망','LilmCentral',(271,206,399,307),8),
    ('shu','슈련 · 화산섬 수원','ShuCentral',(694,185,834,318),7)]:
    dx,dy=cfg['offsets'][land] if land else (0,0)
    box=tuple(v+(dx,dy)[i%2] for i,v in enumerate(box))
    panels=[render(raw,box,scale,cfg['frame']) for raw in models]
    w,h=panels[0].size
    sheet=Image.new('RGB',(2*w+72,h+110),'#102539')
    pen=ImageDraw.Draw(sheet)
    for i,panel in enumerate(panels):
        x=24+i*(w+24)
        pen.text((x,23),title+'   /   '+['변경 전','변경 후'][i],font=ImageFont.truetype('malgunbd.ttf',30),fill=['#c4dae8','#ffe3a0'][i])
        sheet.paste(panel,(x,84))
    sheet.save(out/f'sources-{key}.png')
