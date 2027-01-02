from pathlib import Path
from collections import Counter
import json,sys,zipfile,math,uuid
root=Path('tmp/teo').resolve()
sys.path.insert(0,str(root))
from navigation import Graph,load
from navigation_planner import Planner
out=Path('exports/world3d/teo')
backup=zipfile.ZipFile(out/'before.zip')
nav=json.loads(backup.read('data/world-navigation.json'))
g=Graph(load(root/'data/regions.json'),nav)
ids={i for i in g.xy if g.hubs[i]['region']=='TEO'}
assert len(ids)==80
def code(i):return 'TEO-%03d'%i
def dist(a,b):return math.dist(g.xy[a],g.xy[b])
def pair(e):return tuple(sorted((e['a'],e['b'])))
old={pair(e):e for e in nav['routes'] if {e['a'],e['b']}<=ids and e.get('source')!='manual'}
keep=[e for e in nav['routes'] if pair(e) not in old or e.get('source')=='manual']
nav['routes']=keep
g.build();pl=Planner(g)
print('external',[(e['a'],e['b'],g.info[e['id']]['reason']) for e in keep if {e['a'],e['b']}&ids])
used={pair(e) for e in keep}
roads=[]
def link(a,b,kind):
 k=tuple(sorted([a,b]))
 if k in used:return True
 if list(k) in nav['excludedPairs']:return False
 found=pl.find(g.xy[a],g.xy[b])
 if not found:return False
 via,mountain=found
 e=dict(old.get(k,{}))
 if not e:e=dict(id=uuid.uuid5(uuid.NAMESPACE_URL,'teo/'+a+'/'+b).hex,open=True,both=True,speed=1,risk=0,condition='',review=True,source='교통망 A*')
 if mountain and kind=='일반도로':kind='산길'
 if e.get('a')==b:a,b=b,a;via=via[::-1]
 e.update(a=a,b=b,kind=kind,via=via)
 inspection=g.evaluate(dict(e,review=True))
 if inspection['reason']:return False
 e['crossings']=inspection['crossings']
 if g.evaluate(e)['reason']:return False
 pl.track(e);roads.append(e);used.add(k)
 return True
# Capital spokes first, then feeder branches from towns to their closest connected centre.
connected={code(1)}
for i in [2,3,4,5,6,37]:
 if link(code(1),code(i),'국가 간선도로'):connected.add(code(i))
for tier in [['대도시','소도시','성'],['소규모 거점']]:
 pool={i for i in ids-connected if g.hubs[i]['kind'] in tier}
 failed=set()
 while pool:
  choices=sorted((dist(a,b)*(1 if g.hubs[b]['kind'] in ('소도시','대도시') else 1.22),a,b) for a in pool for b in connected if (a,b) not in failed)
  if not choices:break
  _,a,b=choices[0]
  kind='지역도로' if tier[0]=='대도시' else '일반도로'
  if link(a,b,kind):connected.add(a);pool.remove(a)
  else:failed.add((a,b))
print('connected',len(connected),sorted(ids-connected))
# Retain local links as alternatives; discard obsolete cross-country chords only in staging.
for (a,b),e in old.items():
 if dist(a,b)<=24 and (a,b) not in used:link(a,b,e['kind'])
nav['routes']=keep+roads
# Existing direct services follow the shared local geometry. Preserve identity,
# direction and permissions, without creating additional shortcuts over crests.
g.build()
for k,e in old.items():
 if k in used:continue
 a,b=e['a'],e['b']
 if link(a,b,e['kind']):continue
 plan=g.search(dict(a=a,b=b,strategy='최단거리',review=True))
 points=[p for leg in plan['legs'] for p in leg['points'][1:]]
 e['via']=[p for i,p in enumerate(points[:-1]) if p!=points[i+1]]
 e['crossings']=g.evaluate(dict(e,review=True))['crossings']
 if g.evaluate(e)['reason']:e['review']=True
 roads.append(e)
nav['routes']=keep+roads
seq={r['id']:r for r in nav['routes']}
nav['routes']=[seq.pop(e['id']) for e in json.loads(backup.read('data/world-navigation.json'))['routes']]+list(seq.values())
nav['version']+=1
g.build()
for e in nav['routes']:
 if not ids.intersection(pair(e)):continue
 if g.info[e['id']]['reason']:print('blocked',e['id'],g.info[e['id']]['reason'])
print('roads',len(roads),Counter(e['kind'] for e in roads),sum(len(e['crossings']) for e in roads))
print('missing',[(i,g.issue(i)) for i in ids if g.issue(i)])
for i in sorted(ids-{code(1)}):
 route=g.search(dict(a=code(1),b=i,plan=True))
 if 'error' in route:print('FAIL',i,route)
 if g.hubs[i]['kind']=='대도시':print(i,route.get('distance'))
(root/'data/world-navigation.json').write_text(json.dumps(nav,ensure_ascii=False,indent=2)+'\n','utf8')

