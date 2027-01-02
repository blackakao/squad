"""Bake a portable one-unit gameplay grid from translated GLB land and water nodes."""
import json, struct, math
if __package__:
    from .world_nature import Nature, WET
else:
    from world_nature import Nature, WET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
assets = root / "assets/world3d"
cfg = json.loads((assets/"terrain.json").read_text("utf8"))
nature=Nature(cfg)
w,h = cfg["frame"]
grid = [bytearray(b"~"*w) for _ in range(h)]
heights = [bytearray(w) for _ in range(h)]
slopes = [bytearray(w) for _ in range(h)]
lands = [bytearray(b" "*w) for _ in range(h)]
with (assets/"world.glb").open("rb") as f:
    f.seek(12)
    size,_ = struct.unpack("<II",f.read(8))
    doc = json.loads(f.read(size))
    f.read(8)
    blob = f.read()

def values(i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    fmt = "<"+{5126:"fff",5123:"H",5125:"I"}[a["componentType"]]
    offset = v.get("byteOffset",0)+a.get("byteOffset",0)
    return list(struct.iter_unpack(fmt,blob[offset:offset+a["count"]*struct.calcsize(fmt)]))

def inside(x,y,areas):
    return any(((x-a)/r)**2+((y-b)/s)**2<1 for a,b,r,s in areas)

if __package__:
    from . import teo_relief
else:
    import teo_relief

def terrain(x,y,z,name):
    if name=='Tepetlan':return teo_relief.biome(x+.5,y+.5,z)[1]
    if name in nature.lands:
        feature=nature.cover(name,x+.5,y+.5)
        if feature and feature["type"] not in WET:
            return feature["rule"]
    if inside(x,y,cfg["lakes"].values()): return "L"
    if name=='Main' and nature.north(x+.5,y+.5):
        return nature.desert(x+.5,y+.5,z)[1]
    if z>27 or name=="Main" and 390<x<605 and y<72:return "S"
    if z>13:return "M"
    if name=="Seal":return "W"
    if name=="Tepetlan" and y<116 or name=="Main" and 390<x<605 and y<96:return "D"
    if name=="Tamra" or name.startswith("Jus") or (name=="Main" and
            588<x<684 and min(166+(x-582)*.3125,176+(x-614)*.1)+4<y<302 and x>596-.32*abs(y-200)):
        return "F" if 5<z<10 else "H" if z>=10 else "G" if z>4 else "P"
    if inside(x,y,cfg["forest"]):return "F"
    if any(abs(y-v)<length and abs(x-u-6*math.sin(y*.18))<4
           for u,v,length in [(159,126,36),(856,148,25),(465,375,23)]):return "V"
    if z>8:return "H"
    return "G" if z>4 else "P"

# Draw surface footprints after ground, independent of GLB node ordering.
for node in sorted(doc["nodes"],key=lambda n:n["name"].startswith("Water_")):
    water=node["name"].startswith("Water_")
    if not water and not node["name"].startswith("Land_"):continue
    if water:feature=nature.features[node["name"][6:]]
    land=feature["land"] if water else node["name"][5:]
    tx,_,ty=node.get("translation",(0,0,0))
    ox,oy=cfg["offsets"][land]
    assert [tx+(w-cfg["sourceFrame"][0])/2,ty+(h-cfg["sourceFrame"][1])/2]==[ox,oy]
    for p in doc["meshes"][node["mesh"]]["primitives"]:
        vertices=[(x+tx,z,y+ty) for x,z,y in values(p["attributes"]["POSITION"])]
        ids=iter(values(p["indices"]))
        for i,j,k in zip(ids,ids,ids):
            (x,z,y),(a,b,c),(d,e,f)=[vertices[t[0]] for t in (i,j,k)]
            u,v,r,s=a-x,c-y,d-x,f-y
            det=u*s-v*r
            if not det:continue
            steep=math.hypot((b-z)*s-(e-z)*v,(e-z)*u-(b-z)*r)>abs(det)*math.tan(math.radians(cfg["slopeLimit"]))
            for Y in range(math.floor(min(y,c,f)+h/2),math.ceil(max(y,c,f)+h/2)):
                for X in range(math.floor(min(x,a,d)+w/2),math.ceil(max(x,a,d)+w/2)):
                    dx,dy=X+.5-w/2-x,Y+.5-h/2-y
                    l,m=(dx*s-dy*r)/det,(dy*u-dx*v)/det
                    if l>=0 and m>=0 and l+m<=1:
                        if water:
                            if lands[Y][X]==65+list(cfg["coasts"]).index(feature["land"]):
                                grid[Y][X]=ord(feature["rule"])
                            continue
                        heights[Y][X]=min(255,round(4*(z+l*(b-z)+m*(e-z))))
                        slopes[Y][X]=round(math.degrees(math.atan(math.hypot((b-z)*s-(e-z)*v,(e-z)*u-(b-z)*r)/abs(det))))
                        lands[Y][X]=65+list(cfg["coasts"]).index(node["name"][5:])
                        grid[Y][X]=ord("C" if steep else terrain(X-ox,Y-oy,z+l*(b-z)+m*(e-z),land))
ox,oy=cfg["offsets"]["Main"]
for line in cfg["rivers"].values():
    for (x,y),(a,b) in zip(line,line[1:]):
        n=math.ceil(math.hypot(a-x,b-y)*2)
        for i in range(n):
            row=grid[oy+int(y+(b-y)*i/n)]
            j=ox+int(x+(a-x)*i/n)
            if row[j] not in b"~CL":row[j]=ord("R")
(root/"data/world-grid.json").write_text(json.dumps(dict(height=[row.hex() for row in heights],slope=[row.hex() for row in slopes],terrain=[row.decode() for row in grid], land=[row.decode() for row in lands],names=list(cfg["coasts"])),indent=1),encoding="utf8")
