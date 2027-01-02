"""Blender 5: blender -b --factory-startup --python-exit-code 1 -P tools/build_world3d.py"""
from pathlib import Path
from math import sin, cos, hypot, pi, acos, degrees, floor, ceil, exp
from collections import Counter
import json
import random
import bpy
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
import sys
sys.path.insert(0,str(ROOT/"tools"))
from world_nature import Nature
import teo_relief
OUT = ROOT / "assets/world3d"
SOURCE = ROOT / "exports/world3d"
SOURCE.mkdir(exist_ok=True, parents=True)
cfg = json.loads((OUT / "terrain.json").read_text(encoding="utf8"))
data = json.loads((ROOT / "data/regions.json").read_text(encoding="utf8"))
# Legacy terrain grading and seeded vegetation must not follow relocated markers.
live = data
seeds = json.loads((ROOT / "tools/world3d_relief_sites.json").read_text(encoding="utf8"))
data = {**live, "rows": [dict(r, x=seeds[r["id"]][0], y=seeds[r["id"]][1])
                         if r["type"]=="hub" and r["id"] in seeds else r for r in live["rows"]]}
nature=Nature(cfg)
W,H = cfg["sourceFrame"]
WORLD_W,WORLD_H = cfg["frame"]
offsets=cfg["offsets"]

def placement(land):
    # Bake in the original procedural frame; translation is the only GLB transform.
    dx,dy=offsets[land]
    return dx+(W-WORLD_W)/2,(WORLD_H-H)/2-dy,0
step = cfg["step"]
rng = random.Random(cfg["seed"])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
palette = {}
for key, color in cfg["palette"].items():
    palette[key] = [((b/255+.055)/1.055)**2.4 for b in bytes.fromhex(color)]

material = bpy.data.materials.new("Atlas • flat pigments")
material.use_nodes = True
nodes = material.node_tree.nodes
shader = nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = .93
attribute = nodes.new("ShaderNodeVertexColor")
attribute.layer_name = "Pigment"
material.node_tree.links.new(attribute.outputs["Color"], shader.inputs["Base Color"])

def xyz(x,y,z):
    return x-W/2,H/2-y,z

class Batch:
    def __init__(self):
        self.vertices, self.faces, self.colors = [], [], []

    def face(self, points, pigment, shade=1):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start,start+len(points))))
        self.colors.extend([(*[min(1,v*shade) for v in palette[pigment]],1)]*len(points))

    def finish(self,name,land="Main"):
        if not self.faces:
            return
        mesh = bpy.data.meshes.new(name)
        unique = dict.fromkeys(self.vertices)
        lookup = {p:i for i,p in enumerate(unique)}
        mesh.from_pydata(list(unique),[],[[lookup[self.vertices[i]] for i in f] for f in self.faces])
        attr = mesh.color_attributes.new(name="Pigment",type="BYTE_COLOR",domain="CORNER")
        attr.data.foreach_set("color",[v for c in self.colors for v in c])
        mesh.materials.append(material)
        ob = bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(ob)
        if land:
            ob.location=placement(land)
        return ob

def inside(x,y,poly):
    hit=False
    a,b=poly[-1]
    for c,d in poly:
        if (b>y)!=(d>y) and x < (c-a)*(y-b)/(d-b)+a:
            hit=not hit
        a,b=c,d
    return hit

def oval(x,y,area):
    u,v,a,b=area
    return ((x-u)/a)**2+((y-v)/b)**2

def water(x,y):
    return any(oval(x,y,l)<1 for l in cfg["lakes"].values())

def wooded(x,y):
    x,y=x+5*sin(y*.27)+6*sin(x*.13),y+4*cos(x*.21)+2*sin(y*.3)
    return any(oval(x,y,l)<1 for l in cfg["forest"])

mountains = cfg["ridges"]+list(cfg["summits"].values())
mountains += [(736,244,14,13),(764,280,11,11)]
for u,v,z,r in mountains.copy():
    for _ in range(5):
        angle=rng.uniform(0,2*pi)
        mountains.append((u+.68*r*cos(angle),v+.62*r*sin(angle),z*rng.uniform(.31,.57),r*.47))
def relief(x,y):
    z=3.6+sin(x*.15+y*.09)*.76+cos(y*.18-x*.08)*.6+sin(x*.038)*1.2
    peak=max((h*(1-hypot(x-u,y-v)/r) for u,v,h,r in mountains
              if abs(x-u)<r and abs(y-v)<r),default=0)
    z+=max(0,peak)*(.96+.11*sin(x*.6+y*.4)+.09*cos(x*.82-y*.26))
    if 433<x<585 and 92<y<180:
        z+=max(0,min(9,(x-433)*.5,(585-x)*.5,(y-92)*.6,(180-y)*.6))
    for area in [(907,152,41,35),(607,102,34,21),(536,210,42,41)]:
        z+=9*max(0,min(1,(1-oval(x,y,area))*3))
    for u,v,length in [(159,126,36),(856,148,25),(465,375,23)]:
        if abs(y-v)<length and abs(x-u)<30:
            z*=1-.86*exp(-((x-u-6*sin(y*.18))/5)**2)
    if water(x,y):
        z=13 if x>490 and x<525 else 2.6
    if any(hypot(x-u,y-v)<3.6 for u,v in seed_volcanoes):
        z*=.72
    return max(.65,z+rng.uniform(-.5,.5))

def biome(name,x,y,z):
    if water(x,y): return "river"
    if any(hypot(x-u,y-v)<4 for u,v in seed_volcanoes): return "lava"
    x,y=x+8*sin(y*.12)+5*cos(x*.24),y+6*sin(x*.16)+4*cos(y*.24)
    if name=="Seal": return "swamp" if oval(x,y,(285,32,21,11))<1 else "snow"
    if name=="Main" and 390<x<605 and y<96: return "snow" if y<72 else "desert"
    if name=="South" and x<213 or name=="Nurea" and x<695:
        return "basalt" if z>9 else "steppe"
    if z>27: return "snow"
    if z>12+sin(x*.22)*3: return "stone"
    if wooded(x,y): return "forest"
    if name=="Main":
        if y>169 and x<272: return "dead"
        if x>600 and y<124: return "desert"
        if 455<x<580 and y>174: return "flower"
        if x<414 and y>94: return "field"
    if name=="Tepetlan" and y<116: return "desert"
    if name=="South":
        if x>368:return "swamp"
        if y>342 and y<423:return "flower"
    if name=="Nurea" and 690<x<786 and 350<y<443:return "dead"
    return "plain"

# Replay the original random stream for untouched continents and forest.
seed_volcanoes=cfg["volcanoes"][:3]+[[790,236],[736,244],[764,280]]
seed_coasts=cfg["seedCoasts"]
main=cfg["coasts"]["Main"]
start=main.index(seed_coasts["Main"][0])
end=main.index(seed_coasts["Main"][-1])
seed_main=main[:start]+seed_coasts["Main"]+main[end+1:]
local=random.Random(cfg["seed"]+1)
hubs=[(r["x"]*WORLD_W-offsets["Main"][0],r["y"]*WORLD_H-offsets["Main"][1]) for r in data["rows"]
      if r["type"]=="hub" and r["district"].startswith(("JUS","SHU"))]
def peninsula(x,y):
    return 588<x<684 and min(166+(x-582)*.3125,176+(x-614)*.1)+4<y<302 and x>596-.32*abs(y-200)

def local_height(name,x,y):
    base=3.2+.45*sin(.32*x)+.38*cos(.35*y)
    if name in cfg["shuCones"]:
        u,v,h,r=cfg["shuCones"][name]
        d=hypot(x-u,y-v)
        return base+.78*h*max(0,1-d/r)-4*max(0,1-d/2.5)
    if name.startswith("Shu"):
        return base*.8
    rise=max(h*max(0,1-hypot(x-u,y-v)/r)**1.25 for u,v,h,r in cfg["jusRidges"])
    return base+.76*rise*(1+.08*sin(x+y*.5))

def pigment(name,x,y,z):
    if name in cfg["shuCones"]:
        u,v,h,r=cfg["shuCones"][name]
        if hypot(x-u,y-v)<2.4:return "lava"
        if z>7:return "basalt"
    if name=="ShuNorth":return "stone" if z>4 or sin(x*.4+y*.2)>0 else "steppe"
    if name=="ShuSouth":return "field" if cos(x*.3-y*.2)>.5 else "steppe"
    if name.startswith("Shu"):return "plain"
    if z>10:return "stone"
    if z>5:return "forest"
    return "field" if x<642 and y>202 and sin(x*.46)+cos(y*.44)>-.3 else "plain"

original_trees=[]
legacy_teo=[]
water_meshes={}

def flood(triangle,levels):
    # Clip the water surface against the three linear bed edges, including
    # triangles spanning the inlet and outlet of a lake.
    samples=[levels[p] for p in triangle]
    if not any(samples):return
    cuts=[(v[1]-p[2]) if v else -3 for p,v in zip(triangle,samples)]
    if max(cuts)<=0:return
    feature=samples[cuts.index(max(cuts))][0]
    polygon=[]
    for i,(x,y,z) in enumerate(triangle):
        u,v,w=triangle[i-1]
        a,b=cuts[i-1],cuts[i]
        if (a>0)!=(b>0):
            t=a/(a-b)
            polygon.append(xyz(u+t*(x-u),v+t*(y-v),w+t*(z-w)+.012))
        if b>0:polygon.append(xyz(x,y,z+b+.012))
    color={"Q":"poison","L":"river","R":"river"}[nature.features[feature]["rule"]]
    water_meshes.setdefault(feature,Batch()).face(polygon,color)

trees=[]
def land(name,poly,regional=False):
    xs,ys=zip(*poly)
    natural=name in nature.lands and (regional or name not in seed_coasts)
    original_points=[]
    levels={}
    originals={}
    verts={}
    def vertex(i,j):
        if (i,j) not in verts:
            x,y=(i+rng.uniform(-.23,.23))*step,(j+rng.uniform(-.23,.23))*step
            z=relief(x,y)
            if regional and (name!="Main" or peninsula(x,y)):
                z=local_height(name,x,y)
            if natural:
                old=z
                z,level=nature.vertex(name,x,y,z)
                levels[x,y,z]=level
                originals[x,y,z]=(x,y,old)
            verts[i,j]=(x,y,z)
        return verts[i,j]
    faces=[]
    surface=Batch()
    edge={}
    for i in range(floor(min(xs)/step)-1,ceil(max(xs)/step)+1):
        for j in range(floor(min(ys)/step)-1,ceil(max(ys)/step)+1):
            a,b,c,d=vertex(i,j),vertex(i,j+1),vertex(i+1,j+1),vertex(i+1,j)
            for triangle in ([(a,b,c),(c,d,a)] if (i+j)%2 else [(b,c,d),(d,a,b)]):
                x,y,z=[sum(axis)/3 for axis in zip(*triangle)]
                noise=1 if name in ("Main","South","Nurea","Tepetlan") else .24
                px=x+noise*(sin(y*.42)*3+sin(x*.15)*2)
                py=y+noise*(cos(x*.24)*3+cos(y*.41)*2)
                original=inside(px,py,seed_main if regional and name=="Main" else poly)
                shade=rng.uniform(.87,1.1) if original else 1
                if regional and (name!="Main" or 580<x<690 and 191<y<305):
                    if not inside(x,y,poly):continue
                elif not original:continue
                color=biome(name,x,y,z)
                if regional and (name!="Main" or peninsula(x,y)):
                    color=pigment(name,x,y,z)
                    shade=local.uniform(.87,1.1)
                faces.append((triangle,color,shade))
    if natural:
        faces=nature.refine(name,faces,originals,levels)
        dx,dy=offsets[name]
        sites=[(r['x']*WORLD_W-dx,r['y']*WORLD_H-dy) for r in data['rows']
               if r['type']=='hub' and r['layer']=='지상']
        # Sparse edits on the main continent must not relax unrelated peaks.
        active=faces
        if name=='Main':
            active=[face for face in faces if any(
                v!=originals[v] or (61<v[0]<111 and 53<v[1]<92) for v in face[0])]
        graded=nature.grade(active,originals,levels,sites)
        if name=='Tepetlan':
            # Preserve every triangle intersecting the original water surface.
            fixed={p for tri,_,_ in faces if any(levels[q] and graded[q][2]<levels[q][1] for q in tri) for p in tri}
            for tri,_,_ in faces:flood(tuple(graded[p] for p in tri),{graded[p]:levels[p] for p in tri})
            # Wetland scatter consumes a global seeded stream. Preserve its original
            # slope decisions but place each accepted tree on the new surface.
            verts=[xyz(*graded[p]) for tri,_,_ in faces for p in tri]
            faces3=[(i,i+1,i+2) for i in range(0,len(verts),3)]
            legacy_teo.append((name,BVHTree.FromPolygons(verts,faces3,all_triangles=True)))
            graded=teo_relief.relax(faces,graded,fixed,nature)
        levels={graded[p]:v for p,v in levels.items()}
    for triangle,color,shade in faces:
        if natural:
            original_points.extend(xyz(*originals[p]) for p in triangle)
            triangle=tuple(graded[p] for p in triangle)
            x,y,z=[sum(axis)/3 for axis in zip(*triangle)]
            if name!="Tepetlan":flood(triangle,levels)
            color=nature.pigment(name,x,y,z,color)
            if name=='Tepetlan':color=teo_relief.biome(x,y,z)[0]
        surface.face([xyz(*p) for p in triangle],color,shade)
        for u,v in zip(triangle,triangle[1:]+triangle[:1]):
            if (v,u) in edge:del edge[v,u]
            else:edge[u,v]=1
    coast=Batch()
    for u,v in edge:
        a,b=xyz(*u),xyz(*v)
        dx,dy=b[0]-a[0],b[1]-a[1]
        n=hypot(dx,dy)
        def offset(p,d,h):return (p[0]+dy*d/n,p[1]-dx*d/n,h)
        c,d=offset(a,.65,.6),offset(b,.65,.6)
        resort=name=="South" and any(f["rule"]=="A" and dist<3 for dist,_,f in nature.fields(name,u[0],u[1]))
        coast.face([b,a,c,d],"sand" if resort else "cliff")
        coast.face([d,c,offset(a,1.8,.14),offset(b,1.8,.14)],"sand")
        coast.face([offset(b,1.8,.14),offset(a,1.8,.14),offset(a,3,.05),offset(b,3,.05)],"foam")
        if resort:
            coast.face([offset(b,3,.05),offset(a,3,.05),offset(a,5,.02),offset(b,5,.02)],"shallows")
    if natural:
        original_trees.append((name,BVHTree.FromPolygons(original_points,surface.faces,all_triangles=True)))
    surface.finish("Land_"+name,name)
    coast.finish("Shore_"+name,name)
    trees.append((name,BVHTree.FromPolygons(surface.vertices,surface.faces,all_triangles=True)))

main_state=rng.getstate()
for name,poly in cfg["coasts"].items():
    if name.startswith(("Tamra","Jus")):continue
    land(name,seed_main if name=="Main" else seed_coasts.get(name,poly))
legacy=[pair for pair in trees if pair[0] not in nature.lands or pair[0] in seed_coasts]+original_trees
def sample(x,y,sites=trees):
    best=(0,None,0)
    for name,bvh in sites:
        p,n,_,_=bvh.ray_cast(xyz(x,y,150),(0,0,-1))
        if p and p.z>best[0]:best=(p.z,name,degrees(acos(min(1,max(0,n.z)))))
    return best

def spire(batch,x,y,z,r,h,color,sides=6,land="Main"):
    # Preserve one draw call for forest, shifting each tree as a rigid unit.
    x+=offsets[land][0]-offsets["Main"][0]
    y+=offsets[land][1]-offsets["Main"][1]
    rim=[xyz(x+r*cos(i*2*pi/sides),y-r*sin(i*2*pi/sides),z) for i in range(sides)]
    for a,b in zip(rim,rim[1:]+rim[:1]):
        batch.face([a,b,xyz(x,y,z+h)],color,rng.uniform(.85,1.08))

forest=Batch()
from world_details import Details
details=Details(nature,data,sample,xyz,Batch,cfg)
for u,v,a,b in cfg["forest"]:
    for _ in range(int(a*b*.43)):
        x,y=rng.uniform(u-a,u+a),rng.uniform(v-b,v+b)
        z,site,slope=sample(x,y,legacy)
        if not site or slope>33 or water(x,y) or not wooded(x,y) or hypot(x-327,y-111)<10:continue
        r=rng.uniform(1.25,2.65)
        skip=peninsula(x,y) or (580<x<690 and 203<y<305 and not inside(x,y,main))
        if site=='Main':
            skip=skip or any(d<r*.62 for d,_,_ in nature.fields(site,x,y))
        elif site in nature.lands:
            z=sample(x,y)[0]
            skip=not details.clear(site,x,y,r*.65)
            if site=='Tepetlan':skip=skip or teo_relief.biome(x,y,z)[1]!='F'
        # Consume the same draws even for culled trees to preserve the rest of the world.
        spire(Batch() if skip else forest,x,y,z-.55,r,r*2.7,rng.choice(["pine","leaf","leaf","lime"]),5,site)
del legacy
original_trees.clear()

# Replace only regional meshes. Main reuses the original lattice and shade draws.
trees[:]=[(n,t) for n,t in trees if n not in seed_coasts]
rng.setstate(main_state)
for name,poly in cfg["coasts"].items():
    if name in seed_coasts:
        for prefix in ("Land_","Shore_"):
            obj=bpy.data.objects[prefix+name]
            mesh=obj.data
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)
    elif not name.startswith(("Tamra","Jus")):continue
    land(name,poly,True)

for key,batch in water_meshes.items():
    batch.finish("Water_"+key,nature.features[key]["land"])

ocean=Batch()
# Coarse water independent of the one-unit navigation raster.
for x in range(-WORLD_W, WORLD_W, 80):
    for y in range(-WORLD_H, WORLD_H, 80):
        a,b,c,d=[(x+i,y+j,0) for i,j in [(0,0),(80,0),(80,80),(0,80)]]
        shade=.94+.035*sin(x*.017+y*.04)
        ocean.face([a,b,c],"sea",shade)
        ocean.face([a,c,d],"sea",shade+.03)
ocean.finish("Ocean",None)

def ribbon(points,width,color,name,dash=False,land="Main"):
    batch=Batch()
    for (x,y),(u,v) in zip(points,points[1:]):
        a,b=u-x,v-y
        length=hypot(a,b)
        count=ceil(length/.8)
        last=None
        for i in range(count+1):
            px,py=x+a*i/count,y+b*i/count
            pair=[]
            for sign in (-1,1):
                xx,yy=px+sign*b/length*width,py-sign*a/length*width
                z,site,_=sample(xx,yy)
                if site:pair.append(xyz(xx,yy,z+.42))
            if len(pair)==2 and last and (not dash or i%7<5):
                batch.face([last[0],pair[0],pair[1],last[1]],color)
            last=pair if len(pair)==2 else None
    batch.finish(name,land)

for name,points in cfg["rivers"].items():ribbon(points,.93,"river","River_"+name)
for i,points in enumerate(cfg["borders"]):ribbon(points,.59,"border","Border_"+str(i),True,cfg["borderLands"][i])

for _ in range(620):
    x,y=local.uniform(588,666),local.uniform(182,274)
    z,site,slope=sample(x,y)
    if site!="Main" or not peninsula(x,y) or not 5<z<10 or slope>37:continue
    if any(hypot(x-u,y-v)<4 for u,v in hubs):continue
    r=local.uniform(.85,1.65)
    spire(forest,x,y,z-.4,r,r*2.4,local.choice(["pine","leaf","lime"]),5)
state=rng.getstate()
def scatter_sample(x,y):
    z,site,slope=sample(x,y)
    if site=='Tepetlan':
        slope=sample(x,y,legacy_teo)[2]
    return z,site,slope

details.sample=scatter_sample
details.populate(forest,spire)
details.sample=sample
# Palm trunk shading consumes the detail stream; isolate it from the sacred tree.
detail_state=details.rng.getstate()
details.sources(forest,spire)
details.rng.setstate(detail_state)
rng.setstate(state)
forest.finish("Detail_Forest")
sacred=details.sacred()
tree_location=sacred.location.copy()
sacred.location=(0,0,0)
sacred.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT/"sacred-tree.glb"),export_format="GLB",
                          use_selection=True,export_yup=True,export_animations=False)
sacred.select_set(False)
sacred.location=tree_location
from mathutils import Vector
sacred.location+=Vector(placement(details.tree["land"]))
magic=Batch()
x,y=cfg["sanctuary"]
for i in range(9):
    u,v=x+8*cos(i*pi/4),y+8*sin(i*pi/4)
    if i==8:u,v=x,y
    z=sample(u,v)[0]
    spire(magic,u,v,z-.5,3 if i==8 else 1.5,18 if i==8 else 9,"magic" if i==8 else "gold")
magic.finish("Sanctuary")
for name,(x,y,_,_) in cfg["summits"].items():
    ob=bpy.data.objects.new(name,None)
    ob.location=Vector(xyz(x,y,sample(x,y)[0]))+Vector(placement("Main"))
    scene.collection.objects.link(ob)

def coordinate(r):
    wx,wy=r["x"]*WORLD_W,r["y"]*WORLD_H
    z,site,slope=0,None,0
    for key,bvh in trees:
        a,b=offsets[key]
        x,y=round(wx-a,9),round(wy-b,9)
        p,n,_,_=bvh.ray_cast(xyz(x,y,150),(0,0,-1))
        if p:
            z,site,slope=p.z,key,degrees(acos(min(1,max(0,n.z))))
            break
    cover=nature.cover(site,x,y)
    status="sea" if not site else "lake" if (site=="Main" and water(x,y)) or (cover and cover["rule"] in ("L","Q")) else "steep" if slope>cfg["slopeLimit"] else "ok"
    altitude=z-(cfg["undergroundDepth"] if r.get("layer")=="지하" else 0)
    return dict(id=r["id"],region=r["region"],layer=r.get("layer","지상"),uv=[r["x"],r["y"]],
                position=[round(wx-WORLD_W/2,4),round(altitude,4),round(wy-WORLD_H/2,4)],surface=round(z,4),
                land=site,slope=round(slope,2),status=status)

def save_points(rows,path):
    points=[coordinate(r) for r in rows if r.get("x") is not None and r.get("y") is not None]
    assert len(points)==len({p["id"] for p in points})
    path.write_text(json.dumps(dict(frame=cfg["frame"],points=points),ensure_ascii=False,indent=2),encoding="utf8")
    print(path.name,Counter(p["status"] for p in points),flush=True)
    return points

data=live
points=save_points([r for r in data["rows"] if r["type"]=="hub"],OUT/"settlements.json")
reserved=save_points(data["reservations"],SOURCE/"reservations.json")
report=["# 지형 판정 목록","", "경사 단위: 도. 좌표는 원본을 유지합니다.",""]
for title,items in [("거점",points),("예약",reserved)]:
    report.extend([f"## {title} {len(items)}개", "",str(dict(Counter(p["status"] for p in items))),"",
                   "|ID|판정|경사|","|---|---|---:|"])
    report.extend(f"|{p['id']}|{p['status']}|{p['slope']}|" for p in items if p["status"]!="ok")
(SOURCE/"placement.md").write_text("\n".join(report)+"\n",encoding="utf8")
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.clip_end=5000
            view.region_3d.view_distance=WORLD_W*.8
            view.shading.color_type='VERTEX'
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/"world.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/"world.glb"),export_format="GLB",export_yup=True,
                          export_cameras=False,export_lights=False,export_animations=False)
