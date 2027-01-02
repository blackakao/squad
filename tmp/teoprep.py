from pathlib import Path
import shutil
def edit(name,*changes):
 p=Path('tools')/name
 s=p.read_text('utf8')
 for a,b in changes:
  assert a in s
  s=s.replace(a,b)
 p.write_text(s,'utf8')
edit('build_world3d.py',('from world_nature import Nature','from world_nature import Nature\nimport teo_relief'),
('        levels={graded[p]:v for p,v in levels.items()}', '''        if name=='Tepetlan':
            # Preserve every triangle intersecting the original water surface.
            fixed={p for tri,_,_ in faces if any(levels[q] and graded[q][2]<levels[q][1] for q in tri) for p in tri}
            graded={p:v if p in fixed else teo_relief.shape(v,nature) for p,v in graded.items()}
        levels={graded[p]:v for p,v in levels.items()}'''),
('            color=nature.pigment(name,x,y,z,color)',"""            color=nature.pigment(name,x,y,z,color)
            if name=='Tepetlan':color=teo_relief.biome(x,y,z)[0]"""),
('            skip=not details.clear(site,x,y,r*.65)',"""            skip=not details.clear(site,x,y,r*.65)
            if site=='Tepetlan':skip=skip or teo_relief.biome(x,y,z)[1]!='F'"""))
edit('bake_navigation.py',('def terrain(x,y,z,name):',"""if __package__:
    from . import teo_relief
else:
    import teo_relief

def terrain(x,y,z,name):
    if name=='Tepetlan':return teo_relief.biome(x+.5,y+.5,z)[1]"""))
for p in Path('tools').glob('*.py'):shutil.copy(p,Path('tmp/teo')/p)
