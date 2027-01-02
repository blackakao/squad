from pathlib import Path
import json,sys
sys.path.insert(0,'.')
from tools.teo_nature import features
root=Path('tmp/teo')
read=lambda p:json.loads((root/p).read_bytes())
db=read('data/world-nature.json')
db['types'].append('분지')
db['version']+=1
rows={r['id']:r for r in db['rows']}
for item in features(read('data/world-grid.json')):
 if item['id'] in rows:
  r=rows[item['id']]
  for key in ['countries','center','label','ref','proxy']:r[key]=item[key]
 else:db['rows'].append(item)
(root/'data/world-nature.json').write_text(json.dumps({k:v for k,v in db.items() if k!='rows'},ensure_ascii=False)[:-1]+',\n"rows":[\n'+',\n'.join(json.dumps(r,ensure_ascii=False) for r in db['rows'])+'\n]}\n','utf8')
uv={r['id']:r['uv'] for r in json.loads(Path('assets/world3d/settlements.json').read_bytes())['points']}
seed={r['id']:uv[r['id']] for r in read('data/regions.json')['rows'] if r['type']=='hub' and [r['x'],r['y']]!=uv[r['id']]}
print(len(seed))
Path('tools/world3d_relief_sites.json').write_text(json.dumps(seed,indent=2)+'\n','utf8')
p=Path('tools/build_world3d.py')
s=p.read_text('utf8').replace('nature=Nature(cfg)','''# Legacy terrain grading and seeded vegetation must not follow relocated markers.
live = data
seeds = json.loads((ROOT / "tools/world3d_relief_sites.json").read_text(encoding="utf8"))
data = {**live, "rows": [dict(r, x=seeds[r["id"]][0], y=seeds[r["id"]][1])
                         if r["type"]=="hub" and r["id"] in seeds else r for r in live["rows"]]}
nature=Nature(cfg)''').replace('points=save_points([','data=live\npoints=save_points([')
p.write_text(s,'utf8')
p=Path('tools/index_world_nature.py')
s=p.read_text('utf8').replace("고원 협곡","고원 분지 협곡").replace('    return rows',"""    from tools.teo_nature import features
    return [r for r in rows if r['region']!='Tepetlan' or r['kind'] in ('하천','호수')] + list(features(grid))""")
p.write_text(s,'utf8')
