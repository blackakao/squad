from pathlib import Path
from collections import Counter,defaultdict
import sys,math,json,zipfile,csv,struct
root=Path('tmp/teo').resolve()
sys.path.insert(0,str(root))
from navigation import Graph,load
from navigation_planner import Planner
out=Path('exports/world3d/teo')
z=zipfile.ZipFile(out/'before.zip')
old=lambda n:json.loads(z.read(n))
def save(n,v):
 (root/n).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def code(i):return 'TEO-%03d'%i
def pos(x,y):return (x+389,y+165)
regions=old('data/regions.json')
nav=old('data/world-navigation.json')
cache=old('assets/world3d/settlements.json')
grid=load(root/'data/world-grid.json')
g=Graph(regions,nav)
# Use triangle-centre grid samples from the actual exported GLB. Recalculate
# unquantized Z and normal at each settlement using the same barycentric rule.
raw=(root/'assets/world3d/world.glb').read_bytes()
size=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+size])
def array(i):
 a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
 k=28+size+v.get('byteOffset',0)+a.get('byteOffset',0)
 fmt='<'+{5123:'H',5125:'I',5126:'fff'}[a['componentType']]
 return list(struct.iter_unpack(fmt,raw[k:k+a['count']*struct.calcsize(fmt)]))
node=next(n for n in doc['nodes'] if n['name']=='Land_Tepetlan')
mesh=doc['meshes'][node['mesh']]['primitives'][0]
verts=array(mesh['attributes']['POSITION'])
idx=iter(array(mesh['indices']))
tri=defaultdict(list)
for abc in zip(idx,idx,idx):
 t=[(verts[i][0]+500,verts[i][2]+264,verts[i][1]) for i, in abc]
 for x in range(math.floor(min(a for a,b,c in t)),math.floor(max(a for a,b,c in t))+1):
  for y in range(math.floor(min(b for a,b,c in t)),math.floor(max(b for a,b,c in t))+1):tri[x,y].append(t)
def surface(x,y):
 for (a,b,c),(u,v,w),(j,k,l) in tri[math.floor(x),math.floor(y)]:
  u-=a;v-=b;w-=c;j-=a;k-=b;l-=c
  det=u*k-v*j
  if not det:continue
  p=((x-a)*k-(y-b)*j)/det;q=((y-b)*u-(x-a)*v)/det
  if min(p,q,1-p-q)>=-1e-8:return c+p*w+q*l,math.degrees(math.atan(math.hypot(w*k-l*v,l*u-w*j)/abs(det)))
 raise ValueError((x,y))
anchors=[
(906,153),(891,154),(890,121),(925,166),(909,133),(919,116),(897,146),(915,150),(912,161),(895,162),(884,142),(927,143),
(895,96),(904,91),(911,100),(883,101),(920,98),(893,107),(907,104),(901,79),(880,110),(914,108),
(903,74),(899,85),(894,113),(904,122),(953,190),(936,181),(920,158),(907,170),(933,152),(929,117),
(847,143),(857,153),(870,141),(858,126),(878,130),(869,154),(871,168),(877,119),(888,136),(847,137),
(882,170),(874,177),(887,181),(934,158),(945,160),(876,191),(868,200),(882,198),(955,198),(863,140),
(929,106),(944,119),(936,133),(951,139),(958,151),(939,173),(929,191),(913,201),(872,186),(946,180),(894,118),(921,126),
(876,212),(892,218),(909,210),(928,207),(889,201),(912,191),(899,194),(923,184),
(884,113),(914,177),(900,101),(948,190),(862,147),(894,209),(945,150),(904,141)]
assert len(anchors)==80
land={(x,y) for x,y in tri if grid['land'][y+165][x+389]=='D' and grid['terrain'][y+165][x+389] not in 'CL'}
start=(906,153);area={start};todo=[start]
for x,y in todo:
 for p in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
  if p in land and p not in area:todo.append(p);area.add(p)
print('reachable',len(area),'of',len(land))
assert len(area)>8000
placed=[];changes=[];names={}
for i,(a,b) in enumerate(anchors,1):
 r=g.hubs[code(i)];names[r['id']]=r['name']
 before=g.xy[r['id']]
 candidates=[]
 for x,y in area:
  if abs(x-a)>16 or abs(y-b)>16:continue
  X,Y=pos(x,y);key=grid['terrain'][Y][X];slope=g.slope[Y][X]
  if key in 'RL~C' or slope>(20 if r['kind']=='대도시' else 30 if r['kind']=='소도시' else 38):continue
  if any(math.dist((x+.5,y+.5),p)<4.2 for p in placed):continue
  shore=any(grid['terrain'][Y+dy][X+dx]=='~' for dy in range(-3,4) for dx in range(-3,4))
  cost=math.hypot(x+.5-a,y+.5-b)+.095*slope
  if i in (23,51,65,66,67,68) and not shore:cost+=13
  if 13<=i<=22 and key!='D':cost+=6
  if 43<=i<=52 and i!=51 and key!='F':cost+=5
  if i<=12 and key not in 'PH':cost+=8
  if 53<=i<=64 and key!='M':cost+=4
  candidates.append((cost,x+.5,y+.5))
 _,x,y=min(candidates)
 if i==51:
  x,y=before[0]-389,before[1]-165
  print('harbour',surface(x,y), (int(x),int(y)) in area)
 placed.append((x,y));X,Y=pos(x,y)
 z0,slope=surface(x,y);assert slope<48
 key=g.cell(int(X),int(Y));assert key not in 'RLC~'
 r.update(x=X/1700,y=Y/898)
 entry=next(e for e in cache['points'] if e['id']==r['id'])
 entry.update(uv=[r['x'],r['y']],position=[round(X-850,4),round(z0,4),round(Y-449,4)],surface=round(z0,4),slope=round(slope,2),status='ok',land='Tepetlan')
 role=next(t for end,t in [(12,'수도권'),(22,'건조지 교역'),(32,'항만·보급'),(42,'협곡 교역'),(52,'삼림 생활'),(64,'산악 방위'),(72,'해협 감시'),(80,'왕실 관문')] if i<=end)
 changes.append([r['id'],r['name'],r['kind'],r['district'],r['traits'],*before,X,Y,round(z0,2),round(slope,2),g.data['rules'][key]['name'],role])
with (out/'hubs.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow('ID 명칭 유형 권역 설정 기존X 기존Y 변경X 변경Y 높이 경사 지형 배치근거'.split());w.writerows(changes)
regions['version']+=1
save('data/regions.json',regions);save('assets/world3d/settlements.json',cache)
print(Counter(i[-2] for i in changes),changes[0])

