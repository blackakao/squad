"""Compare the five source regions against the last water-scale snapshot."""
import zipfile, json, math
from collections import Counter
from itertools import groupby
from navigation import ROOT, Graph, cells, load
from navigation_planner import components
from tools.water_area import areas
from tools.world_nature import Nature

out=ROOT/'exports/world3d'
archive=zipfile.ZipFile(out/'pre-sources.zip')
def old(p):return json.loads(archive.read(p))
cfg=load(ROOT/'assets/world3d/terrain.json')
nature=Nature(cfg)
data=load(ROOT/'data/regions.json')
nav=load(ROOT/'data/world-navigation.json')
grid=load(ROOT/'data/world-grid.json')
prior=old('data/world-grid.json')
before=Graph(data,old('data/world-navigation.json'))
before.grid=prior['terrain']
before.land=prior['land']
before.slope=[bytes.fromhex(row) for row in prior['slope']]
before.cache={p['id']:p for p in old('assets/world3d/settlements.json')['points']}
before.build()
g=Graph(data,nav)
g.build()
a=areas(archive.read('assets/world3d/world.glb'))
b=areas((ROOT/'assets/world3d/world.glb').read_bytes())
print('existing waters',[(k,a[k],b.get(k)) for k in a if a[k]!=b.get(k)])
print('land unchanged',grid['land']==prior['land'])
print('isolated',len(components(g)[1]),'issues',[(i,before.issue(i),g.issue(i)) for i in g.xy if before.issue(i)!=g.issue(i)])
print('status',[(i,p['status'],g.cache[i]['status']) for i,p in before.cache.items() if p['status']!=g.cache[i]['status']])
print('blocked',[(e['a'],e['b'],g.info[e['id']]['reason']) for e in nav['routes'] if g.info[e['id']]['reason']!=before.info[e['id']]['reason']])
north=[(x+330,y+165) for x in range(383,613) for y in range(100) if nature.north(x+.5,y+.5) and g.land[y+165][x+330]=='A']
print('north',len(north),Counter(before.cell(x,y) for x,y in north),Counter(g.cell(x,y) for x,y in north))
counts=Counter(''.join(grid['land']))
for f in cfg['features']:
    if 'supply' not in f:continue
    dx,dy=cfg['offsets'][f['land']]
    key=chr(65+grid['names'].index(f['land']))
    area=b.get(f['id'],0)
    points=f['path'][::len(f['path'])-1] if 'path' in f else [f.get('area',f.get('point'))]
    pts=[(x+dx,y+dy) for x,y,*_ in points]
    assert g.land[int(pts[0][1])][int(pts[0][0])]==key
    if 'area' in f:assert g.cell(*pts[0])=='L'
    if 'path' in f:
        assert g.cell(*map(int,pts[0]))=='R'
        assert g.cell(*map(int,pts[-1]))==('L' if f['region']=='HOLY' else '~')
    coord=' → '.join(f'{x}, {y}' for x,y in pts)
    fraction=f'{area/counts[key]*100:.2f}%' if area and key!='A' and f['type']=='LAKE' else '—'
    print(f"|{f['id']} {f['name']}|{coord}|{area:.2f}|{fraction}|{f['supply']}|")
crossings=[]
for e in nav['routes']:
    if e['kind'] in ('해상항로','지하통로'):continue
    path=[g.xy[e['a']],*e['via'],g.xy[e['b']]]
    spans=[((x,y),frac*math.dist(u,v)) for u,v in zip(path,path[1:]) for (x,y),frac in cells(u,v)]
    for wet,section in groupby(spans,key=lambda t:g.cell(*t[0])=='R' and before.cell(*t[0])!='R'):
        if not wet:continue
        chunk=list(section)
        x,y=chunk[len(chunk)//2][0]
        length=sum(v for _,v in chunk)
        kind='도하' if length<4 and max(g.slope[j][i] for (i,j),_ in chunk)<22 else '교량'
        crossings.append(dict(route=e['id'],a=e['a'],b=e['b'],kind=kind,point=[x+.5,y+.5],length=round(length,2),review=True))
print('crossings',crossings)
fixed=0
for y,row in enumerate(g.land):
    for x,key in enumerate(row):
        if key in 'EIJKMNO':continue
        if key=='A' and (nature.north(x-329.5,y-164.5) or 385<x<445 and 212<y<263):continue
        assert g.cell(x,y)==before.cell(x,y) and g.slope[y][x]==before.slope[y][x] and grid['height'][y][x*2:x*2+2]==prior['height'][y][x*2:x*2+2],(x,y,key)
        fixed+=1
print('protected',fixed)
assert data==old('data/regions.json')
assert all(nav[k]==before.data[k] for k in before.data if k not in ('version','rules'))
assert all(nav['rules'][k]==v for k,v in before.data['rules'].items())
assert all(a[k]==b[k] for k in a)
assert grid['land']==prior['land'] and len(g.xy)==840
assert all(g.cache[i]['uv']==p['uv'] and g.cache[i]['status']==p['status'] and g.issue(i)==before.issue(i) for i,p in before.cache.items())
assert all(g.info[i]['reason']==before.info[i]['reason'] for i in g.info)
assert components(g)[1]==components(before)[1]
# Compare mesh payloads independently of node and buffer ordering.
def meshes(raw):
    import struct
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size])
    def payload(index):
        accessor=doc['accessors'][index]
        view=doc['bufferViews'][accessor['bufferView']]
        offset=28+size+view.get('byteOffset',0)
        return raw[offset:offset+view['byteLength']]
    names=('SacredTree_', 'Land_Nurea', 'Land_South','Land_Tepetlan','Land_Seal',
           'Land_ShuWest','Land_LilmEast','Land_LilmSouth','Land_Tamra','Land_Jus',
           'Border_', 'River_', 'Sanctuary')
    return {node['name']:(node.get('translation'),[
        [payload(p['indices'])]+[payload(i) for i in p['attributes'].values()]
        for p in doc['meshes'][node['mesh']]['primitives']])
        for node in doc['nodes'] if node['name'].startswith(names) and 'mesh' in node}
baseline=meshes(archive.read('assets/world3d/world.glb'))
current=meshes((ROOT/'assets/world3d/world.glb').read_bytes())
assert baseline==current,[k for k in baseline if baseline[k]!=current.get(k)]
print('fixed meshes',len(current))
# Classify land cover separately from cliff overrides in the movement layer.
cover=Counter()
for x,y in north:
    z=bytes.fromhex(grid['height'][y])[x]/4
    code=nature.desert(x-329.5,y-164.5,z)[1]
    if before.cell(x,y)!='L':cover[code]+=1
print('biomes',cover)
assert not any(g.cell(x,y)=='S' for x,y in north)
(out/'sources-crossings.json').write_text(json.dumps(crossings,ensure_ascii=False,indent=2),'utf8')
