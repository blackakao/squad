from PIL import Image,ImageDraw,ImageFont
from tools.render_east import ROOT,render
import json,zipfile

out=ROOT/'exports/world3d'
old=zipfile.ZipFile(out/'pre-water.zip')
cfg=json.loads((ROOT/'assets/world3d/terrain.json').read_bytes())
models=[old.read('assets/world3d/world.glb'),(ROOT/'assets/world3d/world.glb').read_bytes()]
for key,title,land,box,scale in [
    ('world','전체 월드맵',None,(0,0,1700,898),1),
    ('south','남부대륙','South',(80,294,522,494),3),
    ('nurea','누레아 · 전쟁폐허와 숲의 요정','Nurea',(695,290,906,498),5),
    ('kingdom','누레아 왕국','NureaEast',(895,295,995,421),7),
    ('teo','테오카틀 왕국','Tepetlan',(800,65,1000,246),5)]:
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
    sheet.save(out/f'water-{key}.png')
