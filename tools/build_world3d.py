"""Blender 5: blender -b --factory-startup --python-exit-code 1 -P tools/build_world3d.py"""
from pathlib import Path
from math import sin, cos, hypot, pi, acos, degrees, floor, ceil, exp
from collections import Counter
import json
import random
import bpy
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/world3d"
SOURCE = ROOT / "exports/world3d"
SOURCE.mkdir(exist_ok=True, parents=True)
cfg = json.loads((OUT / "terrain.json").read_text(encoding="utf8"))
data = json.loads((ROOT / "data/regions.json").read_text(encoding="utf8"))
W,H = cfg["frame"]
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

    def finish(self,name):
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
    if any(hypot(x-u,y-v)<3.6 for u,v in cfg["volcanoes"]):
        z*=.72
    return max(.65,z+rng.uniform(-.5,.5))

def biome(name,x,y,z):
    if water(x,y): return "river"
    if any(hypot(x-u,y-v)<4 for u,v in cfg["volcanoes"]): return "lava"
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

trees=[]
def land(name,poly):
    xs,ys=zip(*poly)
    verts={}
    def vertex(i,j):
        if (i,j) not in verts:
            x,y=(i+rng.uniform(-.23,.23))*step,(j+rng.uniform(-.23,.23))*step
            verts[i,j]=(x,y,relief(x,y))
        return verts[i,j]
    surface=Batch()
    edge={}
    for i in range(floor(min(xs)/step)-1,ceil(max(xs)/step)+1):
        for j in range(floor(min(ys)/step)-1,ceil(max(ys)/step)+1):
            a,b,c,d=vertex(i,j),vertex(i,j+1),vertex(i+1,j+1),vertex(i+1,j)
            for triangle in ([(a,b,c),(c,d,a)] if (i+j)%2 else [(b,c,d),(d,a,b)]):
                x,y,z=[sum(axis)/3 for axis in zip(*triangle)]
                noise=1 if name in ("Main","South","Nurea","Tepetlan") else .24
                if not inside(x+noise*(sin(y*.42)*3+sin(x*.15)*2),
                              y+noise*(cos(x*.24)*3+cos(y*.41)*2),poly):continue
                color=biome(name,x,y,z)
                surface.face([xyz(*p) for p in triangle],color,rng.uniform(.87,1.1))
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
        coast.face([b,a,c,d],"cliff")
        coast.face([d,c,offset(a,1.8,.14),offset(b,1.8,.14)],"sand")
        coast.face([offset(b,1.8,.14),offset(a,1.8,.14),offset(a,3,.05),offset(b,3,.05)],"foam")
    surface.finish("Land_"+name)
    coast.finish("Shore_"+name)
    trees.append((name,BVHTree.FromPolygons(surface.vertices,surface.faces,all_triangles=True)))

for name,poly in cfg["coasts"].items():land(name,poly)
def sample(x,y):
    best=(0,None,0)
    for name,bvh in trees:
        p,n,_,_=bvh.ray_cast(xyz(x,y,150),(0,0,-1))
        if p and p.z>best[0]:best=(p.z,name,degrees(acos(min(1,max(0,n.z)))))
    return best

ocean=Batch()
for x in range(-500,1500,40):
    for y in range(-500,1050,40):
        a,b,c,d=[xyz(x+i,y+j,0) for i,j in [(0,0),(0,40),(40,40),(40,0)]]
        shade=.94+.035*sin(x*.017+y*.04)
        ocean.face([a,b,c],"sea",shade)
        ocean.face([a,c,d],"sea",shade+.03)
ocean.finish("Ocean")

def ribbon(points,width,color,name,dash=False):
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
    batch.finish(name)

for name,points in cfg["rivers"].items():ribbon(points,.93,"river","River_"+name)
for i,points in enumerate(cfg["borders"]):ribbon(points,.59,"border","Border_"+str(i),True)

def spire(batch,x,y,z,r,h,color,sides=6):
    rim=[xyz(x+r*cos(i*2*pi/sides),y-r*sin(i*2*pi/sides),z) for i in range(sides)]
    for a,b in zip(rim,rim[1:]+rim[:1]):
        batch.face([a,b,xyz(x,y,z+h)],color,rng.uniform(.85,1.08))

forest=Batch()
for u,v,a,b in cfg["forest"]:
    for _ in range(int(a*b*.43)):
        x,y=rng.uniform(u-a,u+a),rng.uniform(v-b,v+b)
        z,site,slope=sample(x,y)
        if not site or slope>33 or water(x,y) or not wooded(x,y) or hypot(x-327,y-111)<10:continue
        r=rng.uniform(1.25,2.65)
        spire(forest,x,y,z-.55,r,r*2.7,rng.choice(["pine","leaf","leaf","lime"]),5)
forest.finish("Detail_Forest")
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
    ob.location=xyz(x,y,sample(x,y)[0])
    scene.collection.objects.link(ob)

def coordinate(r):
    x,y=r["x"]*W,r["y"]*H
    z,site,slope=sample(x,y)
    status="sea" if not site else "lake" if water(x,y) else "steep" if slope>cfg["slopeLimit"] else "ok"
    altitude=z-(cfg["undergroundDepth"] if r.get("layer")=="지하" else 0)
    return dict(id=r["id"],region=r["region"],layer=r.get("layer","지상"),uv=[r["x"],r["y"]],
                position=[round(x-W/2,4),round(altitude,4),round(y-H/2,4)],surface=round(z,4),
                land=site,slope=round(slope,2),status=status)

def save_points(rows,path):
    points=[coordinate(r) for r in rows if r.get("x") is not None and r.get("y") is not None]
    assert len(points)==len({p["id"] for p in points})
    path.write_text(json.dumps(dict(frame=cfg["frame"],points=points),ensure_ascii=False,indent=2),encoding="utf8")
    print(path.name,Counter(p["status"] for p in points),flush=True)
    return points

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
            view.region_3d.view_distance=800
            view.shading.color_type='VERTEX'
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/"world.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/"world.glb"),export_format="GLB",export_yup=True,
                          export_cameras=False,export_lights=False,export_animations=False)
