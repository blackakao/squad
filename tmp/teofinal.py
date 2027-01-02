from pathlib import Path
import zipfile,json,struct,shutil,sys,hashlib
root=Path('tmp/teo')
out=Path('exports/world3d/teo')
z=zipfile.ZipFile(out/'before.zip')
exec('def meshes'+Path('tmp/teocheck.py').read_text('utf-8-sig').split('def meshes')[1].split("f='assets/world3d/world.glb'")[0])
f='assets/world3d/world.glb'
a=meshes(z.read(f));b=meshes((root/f).read_bytes());c=meshes(Path('tmp/teofirst.glb').read_bytes())
print('mesh differences',[k for k in set(a)|set(b) if a.get(k)!=b.get(k)])
assert {k for k in set(a)|set(b) if a.get(k)!=b.get(k)}<={'Land_Tepetlan','Shore_Tepetlan','Detail_Forest'}
assert b['Land_Tepetlan']==c['Land_Tepetlan']
def forest(raw):
 size=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+size])
 m=next(m for m in doc['meshes'] if m['name']=='Detail_Forest')
 def array(i):
  acc=doc['accessors'][i];v=doc['bufferViews'][acc['bufferView']]
  j=28+size+v.get('byteOffset',0)+acc.get('byteOffset',0)
  return list(struct.iter_unpack('<fff',raw[j:j+12*acc['count']]))
 tx,_,tz=next(n for n in doc['nodes'] if n['name']=='Detail_Forest').get('translation',(0,0,0))
 return [(x,y,t) for p in m['primitives'] for x,y,t in array(p['attributes']['POSITION']) if not (1200<x+tx+850<1400 and 210<t+tz+449<410)]
a=forest(z.read(f));b=forest((root/f).read_bytes())
print('outside forest',len(a),len(b),a==b);assert a==b
p='assets/world3d/settlements.json'
approved=json.loads(Path('tmp/teoapproved.json').read_bytes())
now=json.loads((root/p).read_bytes())
for r,s in zip(approved['points'],now['points'],strict=True):
 if r['region']=='TEO':
  assert r['uv']==s['uv'] and s['status']=='ok',(r,s)
  if r!=s:print('ground change',r['id'],r['position'],s['position'])
  r.update(s)
(root/p).write_text(json.dumps(approved,ensure_ascii=False,indent=2),'utf8')
p='data/world-nature.json'
(root/p).write_text(json.dumps(json.loads((root/p).read_bytes()),ensure_ascii=False,indent=2)+'\n','utf8')
for f in z.namelist():
 if not f.startswith('tools/'):assert z.read(f)==Path(f).read_bytes(),f
if '--install' in sys.argv:
 for f in ['assets/worldmap.png','assets/world3d/settlements.json','assets/world3d/world.glb','exports/world3d/world.blend','data/world-grid.json','data/world-nature.json','data/regions.json','data/world-navigation.json']:
  shutil.copyfile(root/f,f)
  print(f)
