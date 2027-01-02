from pathlib import Path
import sys,zipfile,json,struct,csv,collections,hashlib
root=Path('tmp/teo').resolve()
sys.path.insert(0,str(root))
from navigation import load,Graph
out=Path('exports/world3d/teo')
z=zipfile.ZipFile(out/'before.zip')
def pair(f):return json.loads(z.read(f)),load(root/f)
o,n=pair('data/regions.json')
ids={r['id'] for r in n['rows'] if r.get('region')=='TEO' and r['type']=='hub'}
assert len(ids)==80
for a,b in zip(o['rows'],n['rows'],strict=True):
 if a['id'] in ids:a.update(x=b['x'],y=b['y'])
 assert a==b
o['version']=n['version'];assert o==n
a,b=pair('assets/world3d/settlements.json')
for r,s in zip(a['points'],b['points'],strict=True):
 if r['id'] not in ids:assert r==s
 else:assert s['uv']==next([i['x'],i['y']] for i in n['rows'] if i['id']==r['id'])
o,m=pair('data/world-navigation.json')
assert {k:v for k,v in o.items() if k not in ('routes','version')}=={k:v for k,v in m.items() if k not in ('routes','version')}
for r,s in zip(o['routes'],m['routes']):
 if {r['a'],r['b']}<=ids:
  for k in ['via','crossings','kind']:r[k]=s[k]
 assert r==s,(r['id'],r.keys(),s.keys())
assert all(e['review'] and {e['a'],e['b']}<=ids for e in m['routes'][len(o['routes']):])
g=Graph(n,m);g.build()
assert len({g.xy[i] for i in ids})==80
assert not any(g.issue(i) for i in ids)
routes=[e for e in m['routes'] if {e['a'],e['b']}&ids]
assert not any(g.info[e['id']]['reason'] for e in routes)
print('crossings',len({tuple(c) for e in routes for c in e.get('crossings',[])}))
with (out/'travel.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['목적지','명칭','확정 최단거리','검토 포함 최단거리','검토 포함 경유','검토 포함 시간(초)'])
 for i in sorted(ids-{'TEO-001'}):
  cmd=dict(a='TEO-001',b=i,strategy='최단거리')
  x=g.search(cmd);y=g.search(dict(cmd,review=True))
  row=[i,g.hubs[i]['name'],round(x['distance'],2),round(y['distance'],2),' → '.join(y['path']),round(y['seconds'],2)]
  if g.hubs[i]['kind']=='대도시':print(row)
  w.writerow(row)
o,n=pair('data/world-nature.json')
for a,b in zip(o['rows'],n['rows']):
 if a['region']!='Tepetlan' or a['kind'] in ('하천','호수'):assert a==b
print('ship',g.info[routes[[e['kind'] for e in routes].index('해상항로')]['id']])
def meshes(raw):
 size=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+size])
 def digest(i):
  v=doc['bufferViews'][doc['accessors'][i]['bufferView']];j=28+size+v.get('byteOffset',0)
  return hashlib.sha256(raw[j:j+v['byteLength']]).digest()
 return {m['name']:[digest(i) for p in m['primitives'] for i in [p['indices'],*p['attributes'].values()]] for m in doc['meshes']}
f='assets/world3d/world.glb';a=meshes(z.read(f));b=meshes((root/f).read_bytes())
print('mesh differences',[k for k in set(a)|set(b) if a.get(k)!=b.get(k)])
print('concurrent changes',[f for f in z.namelist() if z.read(f)!=Path(f).read_bytes()])

