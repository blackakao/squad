import json,collections,zipfile
from pathlib import Path
z=zipfile.ZipFile('exports/world3d/teo/before.zip')
load=lambda f:json.loads((Path('tmp/teo')/f).read_bytes())
f='data/world-grid.json'
o=json.loads(z.read(f));n=load(f)
print('land',n['land']==o['land'])
for g in o,n:
 print(collections.Counter(k for row,l in zip(g['terrain'],g['land']) for k,i in zip(row,l) if i=='D'))
for k in ['terrain','height','slope']:
 print(k,sum(a!=b and l[x//(1 if k=='terrain' else 2)]!='D' for row1,row2,l in zip(n[k],o[k],o['land']) if row1!=row2 for x,(a,b) in enumerate(zip(row1,row2))))
print('water diffs',sum(a!=b and (a in 'LR' or b in 'LR') for row1,row2 in zip(n['terrain'],o['terrain']) for a,b in zip(row1,row2)))
print([r for r in load('assets/world3d/settlements.json')['points'] if r['id']=='TEO-051'])
print('outside cache changes',sum(r!=p for r,p in zip(load('assets/world3d/settlements.json')['points'],json.loads(z.read('assets/world3d/settlements.json'))['points']) if r['region']!='TEO'))

