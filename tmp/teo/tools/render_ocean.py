"""Project the deployed GLB using the same frame as the 2D settlement layer."""
import argparse
import json
import math
import zipfile
from PIL import Image, ImageDraw, ImageFont
from tools.render_east import ROOT, render

OUT=ROOT/'exports/world3d'
ASSETS=ROOT/'assets/world3d'
SEA='#07314d'
GOLD='#ffdfa0'


def font(size):
    return ImageFont.truetype('malgunbd.ttf',size)


def atlas(raw,frame,regions):
    scale=2
    image=render(raw,(0,0,*frame),scale,frame)
    draw=ImageDraw.Draw(image)
    for country in regions:
        if country['type']!='region':continue
        hubs=[r for r in regions if r['type']=='hub' and r['region']==country['id'] and r['layer']!='지하']
        if not hubs:continue
        pos=[sum(r[key] for r in hubs)*n*scale/len(hubs) for key,n in zip(('x','y'),frame)]
        label={'RUIN':'전쟁폐허','UNION':'공동수도권'}.get(country['id'],country['name'])
        draw.text(pos,label,anchor='mm',font=font(22),fill='#fff6cc',stroke_width=3,stroke_fill='#152e35')
    return image


def decorate(image):
    draw=ImageDraw.Draw(image)
    w,h=image.size
    for margin,color in [(23,'#518999'),(31,'#37677b')]:
        draw.rectangle((margin,margin,w-margin,h-margin),outline=color,width=2)
    for j in range(8):
        angle=j*math.pi/4
        def polar(a,r):
            return 182+math.sin(a)*r,178-math.cos(a)*r
        tip=polar(angle,86 if j%2==0 else 49)
        for sign,color in [(-1,GOLD),(1,'#609fa7')]:
            draw.polygon([(182,178),polar(angle+sign*math.pi/4,17),tip],fill=color)
    draw.ellipse((172,168,192,188),fill=SEA,outline=GOLD,width=3)
    draw.text((182,67),'N',font=font(24),fill=GOLD,anchor='mm')
    draw.text((w-108,106),'에르테리아',anchor='ra',font=font(46),fill=GOLD)
    draw.text((w-108,180),'W O R L D   A T L A S',anchor='ra',font=font(22),fill='#99ced3')
    for i in range(4):
        draw.rectangle((110+100*i,h-116,210+100*i,h-106),outline=GOLD,
                       fill=GOLD if i%2==0 else SEA,width=2)
    for i in (0,100,200):
        draw.text((110+i*2,h-94),str(i),anchor='ma',font=font(21),fill=GOLD)


def main(compare):
    config=json.loads((ASSETS/'terrain.json').read_bytes())
    frame=config['frame']
    rows=json.loads((ROOT/'data/regions.json').read_bytes())['rows']
    image=atlas((ASSETS/'world.glb').read_bytes(),frame,rows)
    if compare:
        with zipfile.ZipFile(OUT/'pre-ocean.zip') as archive:
            old=atlas(archive.read('assets/world3d/world.glb'),config['sourceFrame'],
                      json.loads(archive.read('data/regions.json'))['rows'])
        # Same map units per pixel on both panels. Match the main continent.
        sheet=Image.new('RGB',(2640,864),'#091f30')
        pen=ImageDraw.Draw(sheet)
        pen.text((40,36),'에르테리아    /    해역 확장 전후',font=font(38),fill='white')
        pen.text((2598,48),'동일 축척   ·   중앙 대륙 기준 정렬',font=font(24),anchor='ra',fill=GOLD)
        for index,source in enumerate((old,image)):
            x=40+index*1290
            pen.text((x,112),['01  변경 전    1,000 × 528','02  변경 후    1,700 × 898'][index],
                     font=font(26),fill='#9edfdc')
            panel=Image.new('RGB',image.size,'#153244')
            pos=(0,0) if index else tuple(v*2 for v in config['offsets']['Main'])
            panel.paste(source,pos)
            ImageDraw.Draw(panel).rectangle((*pos,pos[0]+source.width-1,pos[1]+source.height-1),outline=GOLD,width=4)
            sheet.paste(panel.resize((1260,666),Image.Resampling.LANCZOS),(x,166))
        sheet.save(OUT/'ocean-comparison.png')
    decorate(image)
    image.save(ROOT/'assets/worldmap.png')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--compare',action='store_true')
    main(parser.parse_args().compare)
