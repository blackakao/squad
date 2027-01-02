from pathlib import Path
import json,shutil
p=Path('tools/teo_relief.py')
s=p.read_text('utf-8-sig').replace('(.94+.15*sin(.41*x+.29*y)+.13*cos(.53*y-.17*x))','(.80+.09*sin(.41*x+.29*y)+.07*cos(.53*y-.17*x))').replace('    return max(.6,z)','    z+=(2.9-z)*max(0,min(1,(10-hypot(x-955,y-198))/6))\n    return max(.6,z)').replace('if z>17','if z>15').replace('if y<108','if y<111')
s+="""

def relax(faces,graded,fixed,nature):
    # Constrain the dry flanks; keep raw escarpments along the crests and gorge.
    values={p:shape(v,nature)[2] if p not in fixed else v[2] for p,v in graded.items()}
    edges=[]
    for tri,_,_ in faces:
        for a,b in zip(tri,tri[1:]+tri[:1]):
            if a>b:continue
            x,y,_=a
            rugged=abs(x-canyon(y))<4 and 110<y<182 or max(values[a],values[b])>21
            edges.append((a,b,hypot(x-b[0],y-b[1])*(1.45 if rugged else .76)))
    for _ in range(14):
        for a,b,limit in edges:
            if values[a]<values[b]:a,b=b,a
            excess=values[a]-values[b]-limit
            if excess<=0:continue
            if a not in fixed:values[a]-=excess*(1 if b in fixed else .5)
            if b not in fixed:values[b]+=excess*(1 if a in fixed else .5)
    return {p:(p[0],p[1],z) for p,z in values.items()}
"""
p.write_text(s,'utf8')
p=Path('tools/build_world3d.py')
s=p.read_text().replace('graded={p:v if p in fixed else teo_relief.shape(v,nature) for p,v in graded.items()}','''for tri,_,_ in faces:flood(tuple(graded[p] for p in tri),{graded[p]:levels[p] for p in tri})
            graded=teo_relief.relax(faces,graded,fixed,nature)''').replace('            flood(triangle,levels)','            if name!="Tepetlan":flood(triangle,levels)')
p.write_text(s,'utf8')
for p in Path('tools').glob('teo*.py'):shutil.copy(p,Path('tmp/teo')/p)
shutil.copy('tools/build_world3d.py','tmp/teo/tools')
p=Path('tmp/teo/data/regions.json')
data=json.loads(p.read_bytes());cache=json.loads(Path('assets/world3d/settlements.json').read_bytes())
uv={i['id']:i['uv'] for i in cache['points']}
for r in data['rows']:
 if r['type']=='hub' and r['id'] in uv:r['x'],r['y']=uv[r['id']]
p.write_text(json.dumps(data),'utf8')
