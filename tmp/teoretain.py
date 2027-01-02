from pathlib import Path
p=Path('tmp/teoroad.py')
s=p.read_text('utf-8-sig')
a=s.index("nav['version']+=1")
s=s[:a]+'''# Existing direct services follow the shared local geometry. Preserve identity,
# direction and permissions, without creating additional shortcuts over crests.
g.build()
for k,e in old.items():
 if k in used:continue
 a,b=e['a'],e['b']
 plan=g.search(dict(a=a,b=b,strategy='최단거리',review=True))
 points=[p for leg in plan['legs'] for p in leg['points'][1:]]
 e['via']=[p for i,p in enumerate(points[:-1]) if p!=points[i+1]]
 e['crossings']=g.evaluate(dict(e,review=True))['crossings']
 if g.evaluate(e)['reason']:e['review']=True
 roads.append(e)
nav['routes']=keep+roads
''' +s[a:]
s=s.replace("route=g.search(dict(a=code(1),b=i,review=True))","route=g.search(dict(a=code(1),b=i,plan=True))")
p.write_text(s,'utf8')

