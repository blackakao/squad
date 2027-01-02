from pathlib import Path
import shutil,zipfile
p=Path('tools/build_world3d.py')
s=p.read_text('utf8').replace('original_trees=[]','original_trees=[]\nlegacy_teo=[]').replace('            graded=teo_relief.relax',"""            # Wetland scatter consumes a global seeded stream. Preserve its original
            # slope decisions but place each accepted tree on the new surface.
            verts=[xyz(*graded[p]) for tri,_,_ in faces for p in tri]
            faces3=[(i,i+1,i+2) for i in range(0,len(verts),3)]
            legacy_teo.append((name,BVHTree.FromPolygons(verts,faces3,all_triangles=True)))
            graded=teo_relief.relax""").replace('details.populate(forest,spire)',"""def scatter_sample(x,y):
    z,site,slope=sample(x,y)
    if site=='Tepetlan':
        slope=sample(x,y,legacy_teo)[2]
    return z,site,slope

details.sample=scatter_sample
details.populate(forest,spire)
details.sample=sample""")
p.write_text(s,'utf8')
root=Path('tmp/teo')
for f in [p,Path('tools/world3d_relief_sites.json')]:shutil.copy(f,root/f)
shutil.copy(root/'assets/world3d/settlements.json','tmp/teoapproved.json')
shutil.copy(root/'assets/world3d/world.glb','tmp/teofirst.glb')
