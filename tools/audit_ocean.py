from pathlib import Path
import json,math,zipfile
from collections import Counter
def load(p):return json.loads(Path(p).read_bytes())
c=load('assets/world3d/terrain.json');g=load('data/world-grid.json');n=load('data/world-navigation.json');d=load('data/regions.json')
ps={p['id']:p for p in load('assets/world3d/settlements.json')['points']}
z=zipfile.ZipFile('exports/world3d/pre-ocean.zip')
def old(p):return json.loads(z.read(p))
orig=old('data/world-grid.json')
prev={p['id']:p for p in old('assets/world3d/settlements.json')['points']}
prior=old('data/world-navigation.json')
shift={chr(i+65):c['offsets'][k] for i,k in enumerate(g['names'])}
from navigation import Graph
from navigation_planner import components
graph=Graph(d,n);graph.build()

before=Graph(old('data/regions.json'),prior)
before.xy={i:(round(r['x']*1000,9),round(r['y']*528,9)) for i,r in before.hubs.items()}
before.grid=orig['terrain'];before.land=orig['land'];before.slope=[bytes.fromhex(r) for r in orig['slope']]
before.cache=prev
before.build()

from navigation import cells
from itertools import combinations
import numpy as np

assert prev.keys()==ps.keys()==graph.xy.keys()==before.xy.keys()
assert components(before)[1]==components(graph)[1]
assert prior['ports']==n['ports']
for i,p in prev.items():
    land=p['land'] or {'HOLY-019':'Main','FOREST-020':'Nurea'}[i]
    dx,dy=c['offsets'][land]
    x,y=before.xy[i]
    assert math.dist(graph.xy[i],(x+dx,y+dy))<1e-7,i
    assert math.dist(ps[i]['uv'],(graph.xy[i][0]/1700,graph.xy[i][1]/898))<1e-8,i
    assert graph.issue(i)==before.issue(i),i
    assert all(p[k]==ps[i][k] for k in ('region','layer','land','status','surface','slope')),i

area=Counter(''.join(orig['land']))
current=Counter(''.join(g['land']))
out=['|육지|원점 이동 X,Y|중앙 기준 ΔX,ΔY|전후 동일 면적(칸)|','|---|---|---|---:|']
for k,(dx,dy) in shift.items():
    assert area[k]==current[k]
    out.append(f"|{k} {g['names'][ord(k)-65]}|{dx},{dy}|{dx-330:+},{dy-165:+}|{area[k]}|")
for key in ('terrain','height','slope','land'):
    def rows(layer):
        return [bytes.fromhex(r) for r in layer[key]] if key in ('height','slope') else layer[key]
    a,b=rows(orig),rows(g)
    for y,row in enumerate(orig['land']):
        for x,k in enumerate(row):
            if k not in shift:continue
            dx,dy=shift[k]
            assert a[y][x]==b[y+dy][x+dx],(key,k,x,y)
out+=['','|항구 또는 기존 차단 구간|전|후|판정|','|---|---:|---:|---|']
assert before.info.keys()==graph.info.keys()
routes={e['id']:e for e in prior['routes']}
for e in n['routes']:
    i=e['id']
    assert all(routes[i][k]==v for k,v in e.items() if k!='via')
    a,b=before.info[i],graph.info[i]
    assert bool(a['reason'])==bool(b['reason'])
    if e['kind']=='해상항로':
        assert not b['reason']
        assert all(graph.cell(*t)=='~' for p,q in zip(e['via'],e['via'][1:]) for t,_ in cells(p,q))
    elif not b['reason']:
        assert a['distance']==b['distance'],i
        continue
    out.append(f"|{graph.hubs[e['a']]['name']}–{graph.hubs[e['b']]['name']}|{a['distance']}|{b['distance']}|{b['reason'] or '해상 통과'}|")
g=orig
grid=np.array([list(row) for row in g['land']])
edge=(grid!=' ')&(np.logical_or.reduce([np.roll(grid,s,a)!=grid for s in (-1,1) for a in (0,1)]))
points={k:np.argwhere(edge&(grid==k))[:,::-1].astype(float) for k in 'ABCDEFGHIJKLMNOPQRSTUV'}
def gap(a,b,shift={}):
 p=points[a]+shift.get(a,(0,0));q=points[b]+shift.get(b,(0,0))
 return math.sqrt(np.min((p[:,0,None]-q[:,0])**2+(p[:,1,None]-q[:,1])**2))
out+=['','|해역(위 키 기준)|전|후|배율|','|---|---:|---:|---:|']
def measure(name,pairs,reduce=min):
    a,b=[reduce([gap(i,j,s) for i,j in pairs]) for s in ({},shift)]
    out.append(f'|{name}|{a:.2f}|{b:.2f}|{b/a:.2f}|')
for pair in 'AB AC AD BC AE BE AF GH CG AR'.split():measure(pair,[pair])
for group,others in [('MNOPQ','AB'),('IJKL','ACD')]:
    for k in others:measure(k+'–'+group,[k+j for j in group])
    measure(group+' 전체 쌍 평균',list(combinations(group,2)),np.mean)
    for a,b in combinations(group,2):measure(a+b,[a+b])
print('\n'.join(out))
