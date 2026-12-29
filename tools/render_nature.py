"""Bake three GLB atlas insets and, with --compare, pre/post project views."""
import argparse
import json
import zipfile
import io
from PIL import Image, ImageDraw, ImageFont, ImageFilter
if __package__:
    from .render_east import render, ROOT
else:
    from render_east import render, ROOT

OUT=ROOT/'exports/world3d'
ATLAS=ROOT/'assets/worldmap.png'
AREAS=[
    ('south','남부대륙',(25,278,542,492),'B',
     [(160,372,'소악마 군단'),(289,384,'쀼랜드'),(438,404,'돌연변이'),(310,324,'공동수도권')]),
    ('nurea','누레아 대륙',(548,275,1000,501),'CH',
     [(644,395,'철의 요정'),(747,382,'전쟁폐허'),(843,365,'숲의 요정'),(956,348,'누레아 왕국')]),
    ('teo','테오카틀 왕국',(807,44,1000,244),'D',[(904,159,'테오카틀 왕국')])]


def font(size):
    return ImageFont.truetype('malgunbd.ttf',size)


def bake(compare=False):
    if 'offsets' in json.loads((ROOT/'assets/world3d/terrain.json').read_bytes()):
        raise SystemExit('Expanded frame: use python -m tools.render_ocean')
    current=(ROOT/'assets/world3d/world.glb').read_bytes()
    original=None
    if compare:
        with zipfile.ZipFile(OUT/'pre-nature.zip') as archive:
            original=archive.read('assets/world3d/world.glb')
            atlas=Image.open(io.BytesIO(archive.read('assets/worldmap.png'))).convert('RGB')
    else:
        atlas=Image.open(ATLAS).convert('RGB')
    grid=json.loads((ROOT/'data/world-grid.json').read_bytes())
    for key,name,box,lands,labels in AREAS:
        x,y,a,b=box
        scale=5 if key!='teo' else 8
        image=render(current,box,scale)
        if original:
            prior=render(original,box,scale)
            width=1380 if key!='teo' else 820
            height=round(width*(b-y)/(a-x))
            sheet=Image.new('RGB',(2*width+48,height+110),'#0b2230')
            pen=ImageDraw.Draw(sheet)
            pen.text((18,10),name+'   /   지형 수직 투영',font=font(28),fill='white')
            for i,source in enumerate([prior,image]):
                left=16+i*(width+16)
                pen.text((left,55),['01   변경 전','02   변경 후'][i],font=font(21),fill='#94e5cd')
                sheet.paste(source.resize((width,height),Image.Resampling.LANCZOS),(left,94))
            sheet.save(OUT/f'nature-{key}.png')
        # Composite only on the target land IDs and their surf; protect other islands.
        mask=Image.frombytes('L',(a-x,b-y),bytes(255 if k in lands else 0
                    for row in grid['land'][y:b] for k in row[x:a]))
        mask=mask.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(1))
        for j,row in enumerate(grid['land'][y:b]):
            for i,k in enumerate(row[x:a]):
                if k!=' ' and k not in lands:mask.putpixel((i,j),0)
        pen=ImageDraw.Draw(image)
        for u,v,title in labels:
            pen.text(((u-x)*scale,(v-y)*scale),title,font=font(8*scale),anchor='mm',
                     fill='#192734',stroke_width=scale,stroke_fill='#fff1ce')
        l,t,r,bottom=[round(v*atlas.size[i%2]/(1000,528)[i%2]) for i,v in enumerate(box)]
        atlas.paste(image.resize((r-l,bottom-t),Image.Resampling.LANCZOS),(l,t),mask.resize((r-l,bottom-t)))
    atlas.save(ATLAS)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--compare',action='store_true',help='use pre-nature.zip as the immutable baseline')
    bake(parser.parse_args().compare)
