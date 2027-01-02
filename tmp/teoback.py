from pathlib import Path
import shutil,zipfile
root=Path('tmp/teo')
out=Path('exports/world3d/teo')
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(out/'before.zip','x',zipfile.ZIP_DEFLATED) as z:
 for f in 'data/regions.json data/world-grid.json data/world-nature.json data/world-navigation.json data/dungeons.json assets/world3d/world.glb assets/world3d/terrain.json assets/world3d/settlements.json exports/world3d/world.blend tools/build_world3d.py tools/bake_navigation.py tools/world_nature.py'.split():
  z.write(f);p=root/f;p.parent.mkdir(exist_ok=True,parents=True);shutil.copy(f,p)
for p in Path('tools').glob('*.py'):shutil.copy(p,root/'tools')
for p in Path('.').glob('*.py'):shutil.copy(p,root)
