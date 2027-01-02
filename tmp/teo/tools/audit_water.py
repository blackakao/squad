"""Verify unchanged topology and export review-only water crossings."""
from tools.render_east import ROOT
import json,zipfile,math
from tools.world_nature import curve

out=ROOT/'exports/world3d'
archive=zipfile.ZipFile(out/'pre-water.zip')
from tools.water_area import areas
from navigation import Graph,load,cells
from navigation_planner import components,proposals
from collections import Counter
def old(p):return json.loads(archive.read(p))
cfg=load(ROOT/'assets/world3d/terrain.json')
if 'northDesert' in cfg:
    raise SystemExit('Historical water pass. Use python -m tools.audit_sources instead.')
prior=old('assets/world3d/terrain.json')
a,b=areas(archive.read('assets/world3d/world.glb')),areas((ROOT/'assets/world3d/world.glb').read_bytes())
nav=load(ROOT/'data/world-navigation.json')
data=load(ROOT/'data/regions.json')
g=Graph(data,nav);g.build()
before=Graph(data,nav)
grid=old('data/world-grid.json')
before.grid=grid['terrain'];before.slope=[bytes.fromhex(row) for row in grid['slope']]
before.cache={p['id']:p for p in old('assets/world3d/settlements.json')['points']}
before.build()

from itertools import groupby
from tools.world_nature import Nature
nature=Nature(cfg)
assert set(a)==set(b)
assert all(v>0 for v in b.values())
assert list(g.land)==grid['land']
assert data==old('data/regions.json') and nav==old('data/world-navigation.json')
assert all(a[k]==b[k] for k in cfg['rivers'])
assert all(cfg[k]==prior[k] for k in ('coasts','offsets','rivers','lakes','frame','borders'))
assert all(g.cache[i]['uv']==before.cache[i]['uv'] for i in g.xy)
assert components(g)[1]==components(before)[1]
assert all(g.info[i]['reason']==before.info[i]['reason'] for i in g.info)
issues=[(i,before.issue(i),g.issue(i)) for i in g.xy if before.issue(i)!=g.issue(i)]
assert all(previous and not current for _,previous,current in issues),issues
assert all(p['status']==g.cache[i]['status'] for i,p in before.cache.items())
fixed={chr(65+i) for i,k in enumerate(grid['names']) if k not in nature.lands}
for y,row in enumerate(g.land):
    for x,ch in enumerate(row):
        if ch in fixed:assert g.cell(x,y)==grid['terrain'][y][x]
print('changed',issues,'warnings',len(proposals(g)),'blocked',sum(bool(v['reason']) for v in g.info.values()))
print('cache',[(i,p['status'],g.cache[i]['status']) for i,p in before.cache.items() if g.cache[i]['status']!=p['status']])
features={f['id']:f for f in cfg['features']}
crossings=[]
for e in nav['routes']:
    if e['kind'] in ('지하통로','해상항로'):continue
    line=[g.xy[e['a']],*e['via'],g.xy[e['b']]]
    spans=[((x,y),frac*math.dist(u,v)) for u,v in zip(line,line[1:]) for (x,y),frac in cells(u,v)]
    for wet,section in groupby(spans,key=lambda t:g.cell(*t[0])=='R'):
        if not wet:continue
        chunk=list(section)
        x,y=chunk[len(chunk)//2][0]
        land=grid['names'][ord(g.land[y][x])-65]
        if land not in nature.lands:continue
        dx,dy=cfg['offsets'][land]
        river=min((d,f['id']) for d,_,f in nature.fields(land,x+.5-dx,y+.5-dy) if f['rule']=='R')[1]
        length=sum(t[1] for t in chunk)
        kind='도하' if length<4 and max(g.slope[j][i] for (i,j),_ in chunk)<22 else '교량'
        crossings.append(dict(route=e['id'],river=river,kind=kind,point=[x+.5,y+.5],length=round(length,2),review=True))
history=load(out/'nature-candidates.json')['crossings']
for item in history:
    dx,dy=cfg['offsets'][features[item['river']]['land']]
    x,y=item['point']
    item['point']=[x+dx,y+dy]
    item['stillWet']=g.cell(int(x+dx),int(y+dy))=='R'
    item['sameCrossing']=any(e['river']==item['river'] and e['route']==item['route']
                             and math.dist(e['point'],item['point'])<1e-6 for e in crossings)
print('crossings',Counter(e['kind'] for e in crossings),'old',Counter(e['stillWet'] for e in history))
(out/'water-crossings.json').write_text(json.dumps(dict(previous=history,current=crossings),ensure_ascii=False,indent=2),'utf8')
rows=['|하천|기존 폭|보정 폭|비율|발원부 → 하구·합류부|','|---|---:|---:|---:|---|']
lakes=['|호수|이전 수면|현재 수면|비율|','|---|---:|---:|---:|']
for f in prior['features']:
    k=f['id']
    h=features[k]
    if k not in a:continue
    if h['type']=='RIVER':
        path=list(curve(h['path']))
        assert all(p[2]>=q[2] for p,q in zip(path,path[1:]))
        w,v=2*f['width'],2*h['width']
        lo,hi=cfg['riverScale']['profile'][::4]
        rows.append(f"|{k} {h['name']}|{w:.2f}|{v:.2f}|{100*v/w:.1f}%|{lo*v:.2f} → {hi*v:.2f}|")
    else:
        lakes.append(f"|{k} {h['name']}|{a[k]:.2f}|{b[k]:.2f}|{100*b[k]/a[k]:.1f}%|")
print('\n'.join(rows+['']+lakes))
