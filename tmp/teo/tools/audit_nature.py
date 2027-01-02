"""Compare this nature pass against pre-nature.zip; never persist route edits."""
from collections import Counter
from itertools import groupby
from math import dist
import json
import struct
import zipfile
from navigation import ROOT, ASSETS, Graph, cells, load
from navigation_planner import Planner, components, proposals, nearby, center
from tools.world_nature import Nature, curve

out=ROOT/'exports/world3d'
cfg=load(ASSETS/'terrain.json')
if 'offsets' in cfg:
    raise SystemExit('Historical source-frame audit. Use python -m tools.audit_ocean for the expanded map.')
nature=Nature(cfg)
grid=load(ROOT/'data/world-grid.json')
content=load(ROOT/'data/regions.json')
nav=load(ROOT/'data/world-navigation.json')
g=Graph(content,nav)
g.build()
with zipfile.ZipFile(out/'pre-nature.zip') as archive:
    def old(path):
        return json.loads(archive.read(path))
    assert old('data/regions.json')==content
    assert old('assets/world3d/terrain.json')['coasts']==cfg['coasts']
    previous=old('data/world-navigation.json')
    assert all(nav[k]==previous[k] for k in ('routes','tiles','walls','ports'))
    baseline=old('data/world-grid.json')
    before=Graph(content,previous)
    before.cache={p['id']:p for p in old('assets/world3d/settlements.json')['points']}
    before.land=baseline['land']
    before.grid=baseline['terrain']
    before.slope=[bytes.fromhex(r) for r in baseline['slope']]
    before.build()
    prior_model=archive.read('assets/world3d/world.glb')

assert grid['land']==baseline['land'] and grid['names']==baseline['names']
affected={chr(65+grid['names'].index(name)) for name in nature.lands}
for y,row in enumerate(grid['land']):
    for x,land in enumerate(row):
        if land in affected:continue
        for key,n in [('terrain',1),('slope',2),('height',2)]:
            assert grid[key][y][x*n:x*n+n]==baseline[key][y][x*n:x*n+n],(x,y,key)
assert len(nature.features)==len(cfg['features'])
assert all(f['rule'] in nav['rules'] for f in cfg['features'])
assert all(g.cache[i]==p for i,p in before.cache.items() if p['land'] not in nature.lands)
assert all(g.cache[i]['uv']==[r['x'],r['y']] and g.cache[i]['land']==before.cache[i]['land']
           for i,r in g.hubs.items())

def stats(raw):
    doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    primitives=[p for m in doc['meshes'] for p in m['primitives']]
    return dict(bytes=len(raw),meshes=len(doc['meshes']),
                triangles=sum(doc['accessors'][p['indices']]['count']//3 for p in primitives))

regions={f['region'] for f in cfg['features']}|{'UNION'}
members=[i for i,r in g.hubs.items() if r['region'] in regions]
islands=Counter(g.cache[i]['land'] for i in members if g.hubs[i]['region']=='NUR')
assert islands=={'NureaEast':14,'NureaWest':11}
assert Counter(g.hubs[i]['layer'] for i in members if g.hubs[i]['region']=='IRON')=={'지상':15,'지하':10}
suggestions=proposals(g)
collisions=[]
for i in members:
    x,y=g.xy[i]
    key=g.cell(int(x),int(y))
    reason=g.issue(i) or ('하천' if key=='R' else '')
    if not reason:continue
    point=suggestions.get(i,{}).get('point')
    if key=='R':
        point=next((center(t) for t in nearby((x,y),15) if g.land[t[1]][t[0]]==g.continent(i)
                    and g.cell(*t) not in 'RLQ~C' and nav['rules'][g.cell(*t)]['open']),None)
    collisions.append(dict(id=i,name=g.hubs[i]['name'],old=before.issue(i),reason=reason,
                           point=g.xy[i],candidate=point,review=True))

crossings=[]
detours=[]
planner=Planner(g)
for e in nav['routes']:
    if before.info[e['id']]['reason']:continue
    a,b=e['a'],e['b']
    if g.info[e['id']]['reason']:
        path=planner.find(g.xy[a],g.xy[b])
        via=path[0] if path and not g.evaluate(dict(e,via=path[0]))['reason'] else None
        detours.append(dict(route=e['id'],a=a,b=b,via=via,review=True))
    if e['kind'] in ('지하통로','해상항로'):continue
    line=[g.xy[a],*e['via'],g.xy[b]]
    spans=[]
    for u,v in zip(line,line[1:]):
        for (x,y),frac in cells(u,v):
            wet=g.cell(x,y)=='R' and before.cell(x,y)!='R'
            spans.append((wet,(x,y),frac*dist(u,v)))
    for wet,section in groupby(spans,key=lambda t:t[0]):
        if not wet:continue
        chunk=list(section)
        x,y=chunk[len(chunk)//2][1]
        site=grid['names'][ord(g.land[y][x])-65]
        river=min((item for item in nature.fields(site,x+.5,y+.5) if item[2]['rule']=='R'),
                  key=lambda item:item[0])[2]
        width=sum(t[2] for t in chunk)
        kind='도하' if width<4 and max(g.slope[j][i] for _,(i,j),_ in chunk)<22 else '교량'
        crossings.append(dict(route=e['id'],a=a,b=b,river=river['id'],kind=kind,
                              point=center((x,y)),length=round(width,2),review=True))

for f in cfg['features']:
    if f['type']=='RIVER':
        path=list(curve(f['path']))
        assert all(a[2]>=b[2] for a,b in zip(path,path[1:]))
        terrain=[g.cell(int(x),int(y)) for x,y,h in path]
        assert set(terrain)<={'R','L','~'} and terrain[0]=='R' and terrain[-1]=='~',(f['id'],terrain)
    if f['rule'] in ('L','Q','Z'):
        assert g.cell(*f['area'][:2])==f['rule']
assert all(g.cell(int(x),int(y)) not in 'RLQ' for x,y,_ in curve(nature.features['N-D1']['path']))
isolated=[components(source)[1] for source in (before,g)]
report=dict(models=[stats(prior_model),stats((ASSETS/'world.glb').read_bytes())],
            counts=Counter(f['type'] for f in cfg['features']),hubs=len(members),
            isolated=[len(v) for v in isolated],regionalIsolated=[sorted(set(v)&set(members)) for v in isolated],
            addedIsolated=sorted(set(isolated[1])-set(isolated[0])),
            cleared=[i for i in members if before.issue(i) and not g.issue(i)],
            collisions=collisions,detours=detours,crossings=crossings)
(out/'nature-candidates.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf8')
print(report['models'],report['counts'],len(members),report['isolated'],[len(v) for v in report['regionalIsolated']])
print('issues',len(collisions),'new',[p['id'] for p in collisions if not p['old']],
      'detours',len(detours),'crossings',Counter(p['kind'] for p in crossings))
