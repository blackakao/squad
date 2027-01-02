"""Seed selection proxies from the same local coordinates as build_world3d/bake_navigation.
Existing management entries are never replaced when new references are added.
"""
from math import sin
import json
import re
from navigation import ROOT, ASSETS, load
from tools.world_nature import curve

TYPES='산 산맥 하천 호수 숲 사막 늪지 평야 고원 분지 협곡 해협 바다 섬 화산 오아시스 기타'.split()

def build(c):
    rows=[]
    def add(key,kind,land,ref,shape,points,name='',region=None,radius=0,priority=40,source=''):
        dx,dy=c['offsets'][land]
        path=[[round(x+dx,3),round(y+dy,3)] for x,y,*_ in points]
        center=path[len(path)//2] if shape=='line' else [round(sum(t)/len(t),3) for t in zip(*path)]
        rows.append(dict(id=key,kind=kind,name=name,sourceLabel=source,countries=[region] if region else [],
            region=land,description='',center=center,label=center,visible=bool(name or source),
            minZoom=1 if priority>=80 else 2,priority=priority,ref=ref,
            proxy=dict(shape=shape,points=path,radius=radius)))
    def oval(key,kind,land,ref,area,**kwargs):
        x,y,rx,ry=area
        add(key,kind,land,ref,'oval',[(x,y)],radius=[rx,ry],**kwargs)
    for f in c['features']:
        kind=dict(RIVER='하천',MOUNTAIN_RANGE='산맥',LAKE='호수',POLLUTED_LAKE='호수',OASIS='오아시스',
                  FOREST='숲',SWAMP='늪지',MOUNTAIN='산').get(f['type'],'기타')
        args=(f['id'],kind,f['land'],'features/'+f['id'])
        meta=dict(region=f.get('region'),priority=80 if f.get('landmark') else 55)
        meta['source' if f.get('nameStatus')=='descriptive' else 'name']=f['name']
        if 'path' in f:add(*args,'line',curve(f['path']),radius=f['width'],**meta)
        elif 'clusters' in f:oval(*args,f['clusters'][0],**meta)
        elif 'area' in f:oval(*args,f['area'],**meta)
        else:oval(*args,[*f['point'][:2],3,3],**meta)
        if f.get('clusters'):
            dx,dy=c['offsets'][f['land']]
            rows[-1]['proxy']['clusters']=[[x+dx,y+dy,a,b] for x,y,a,b in f['clusters']]
    for name,(x,y,h,r) in c['summits'].items():
        oval('peak:'+name,'산','Main','summits/'+name,[x,y,r*.45,r*.45],name=name,region='MOUNT',priority=95)
    for name,area in c['lakes'].items():
        oval('lake:'+name,'호수','Main','lakes/'+name,area,name=name,priority=85)
    for name,line in c['rivers'].items():
        add('river:'+name,'하천','Main','rivers/'+name,'line',line,name=name,radius=.93,priority=80)
    oval('sanctuary','기타','Main','sanctuary',[*c['sanctuary'],5,5],name='마법사 성역',priority=80)
    for group in ('forest','ridges','jusRidges','volcanoes'):
        for i,point in enumerate(c[group]):
            x,y=point[:2]
            if group=='volcanoes':
                land=['South','South','Nurea','ShuNorth','ShuWest','ShuSouth'][i]
                kind,area='화산',[x,y,5,5]
            else:
                land='Main'
                if y>300:land='South' if x<570 else ('NureaEast' if x>900 else 'Nurea')
                elif x>850:land='Tepetlan'
                elif x==285 and y==32:land='Seal'
                elif group=='ridges' and i in (23,24,25):continue  # superseded by island relief
                kind,area=('숲',point) if group=='forest' else ('산맥',[x,y,point[3],point[3]*.8])
            oval(group+':'+str(i),kind,land,group+'/'+str(i),area)
    for i,area in enumerate([(907,152,41,35),(607,102,34,21),(536,210,42,41)]):
        oval('high:'+str(i),'고원','Tepetlan' if not i else 'Main','relief/plateau/'+str(i),area)
    for i,(x,y,r) in enumerate([(159,126,36),(856,148,25),(465,375,23)]):
        add('valley:'+str(i),'협곡',['Main','Tepetlan','South'][i],'relief/valley/'+str(i),'line',
            [(x+6*sin(j*.18),j) for j in range(y-r,y+r+1,2)],radius=4)
    wall=c['borders'][c['northDesert']['wallIndex']]
    add('northDesert','사막','Main','northDesert','polygon',[(383,74),(440,48),(477,27),(520,49),(569,52),(612,70),*wall[::-1]],region='NORTH')
    oval('seal:marsh','늪지','Seal','biome/Seal',[285,32,21,11],region='SEAL')
    for land,poly in c['coasts'].items():
        if land not in ('Main','South','Nurea','Tepetlan'):
            add('island:'+land,'섬',land,'coasts/'+land,'polygon',poly,priority=10)
    # Large biome patches use the actual baked cells rather than fictional borders.
    grid=load(ROOT/'data/world-grid.json')
    # Sea cells exclude land and inland water. For the strait use only rows
    # where both Nurea islands face each other, not a hand-drawn rectangle.
    sea=[[y,m.start(),m.end()] for y,row in enumerate(grid['terrain']) for m in re.finditer('~+',row)]
    west,east=[chr(65+grid['names'].index('Nurea'+k)) for k in ('West','East')]
    channel=[[y,x,end] for y,x,end in sea if x and grid['land'][y][x-1:x]==west and grid['land'][y][end:end+1]==east]
    for key,kind,spans in [('ocean','바다',sea),('NureaWest-East','해협',channel)]:
        if not spans:continue
        y,x,end=spans[len(spans)//2]
        center=[(x+end)/2,y+.5]
        rows.append(dict(id='water:'+key,kind=kind,name='',sourceLabel='',countries=[],region=key,
            description='',center=center,label=center,visible=False,minZoom=1,priority=2 if key=='ocean' else 12,
            ref='world-grid/sea/'+key,proxy=dict(shape='cells',spans=spans,points=[center],radius=0)))
    for key,kind in [('P','평야'),('F','숲'),('D','사막'),('W','늪지')]:
        left={(x,y) for y,line in enumerate(grid['terrain']) for x,k in enumerate(line) if k==key}
        for seed in sorted(left):
            if seed not in left:continue
            left.remove(seed);part=[seed]
            for x,y in part:
                for p in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if p in left:left.remove(p);part.append(p)
            if len(part)<250:continue
            x,y=seed;land=grid['names'][ord(grid['land'][y][x])-65]
            dx,dy=c['offsets'][land]
            mx,my=[sum(t)/len(t) for t in zip(*part)]
            u,v=min(part,key=lambda p:(p[0]-mx)**2+(p[1]-my)**2)
            add(f'grid:{key}:{x}:{y}',kind,land,'world-grid/'+key,'cells',[(u-dx+.5,v-dy+.5)],priority=18)
            spans=[]
            for x,y in sorted(part,key=lambda p:(p[1],p[0])):
                if spans and spans[-1][0]==y and spans[-1][2]==x:spans[-1][2]+=1
                else:spans.append([y,x,x+1])
            rows[-1]['proxy']['spans']=spans
    from tools.teo_nature import features
    return [r for r in rows if r['region']!='Tepetlan' or r['kind'] in ('하천','호수')] + list(features(grid))

if __name__=='__main__':
    path=ROOT/'data/world-nature.json'
    db=load(path) if path.exists() else dict(version=0,types=TYPES,rows=[])
    ids={r['id'] for r in db['rows']}
    fresh=[r for r in build(load(ASSETS/'terrain.json')) if r['id'] not in ids]
    if fresh:
        db['rows'].extend(fresh);db['version']+=1
        path.write_text(json.dumps({k:v for k,v in db.items() if k!='rows'},ensure_ascii=False)[:-1]+',\n"rows":[\n'+',\n'.join(json.dumps(r,ensure_ascii=False) for r in db['rows'])+'\n]}'+'\n','utf8')
    print(len(fresh),'added;',len(db['rows']),'features')
