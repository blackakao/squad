"""Non-persistent checks: python -m tools.check_navigation"""
from navigation import ROOT, Graph, load
from navigation_planner import Planner, proposals, components

data=load(ROOT/"data/world-navigation.json")
g=Graph(load(ROOT/"data/regions.json"),data)
g.build()
assert len(g.info)==len(data["routes"])
# Tamra's inland links remain visible for review, never traversable.
blocked=[e for e in data["routes"] if g.info[e["id"]]["reason"]]
assert len(blocked)==4
assert {e["a"] for e in blocked}=={"JUS-019","JUS-017","JUS-013","JUS-021"}
assert all(e["b"]=="JUS-022" and e["review"] and
           g.info[e["id"]]["reason"]=="다른 육지" for e in blocked)
assert len(proposals(g))==109
assert not data["rules"]["Q"]["open"] and data["rules"]["U"]["open"]
assert data["rules"]["U"]["speed"]<data["rules"]["P"]["speed"]
assert all(data["rules"][k]["open"] for k in ("Y","Z","A"))
config=load(ROOT/"assets/world3d/terrain.json")
for feature in config["features"]:
    if feature.get("rule") in ("L","Q","Z"):
        x,y=feature["area"][:2]
        dx,dy=config["offsets"][feature["land"]]
        assert g.cell(x+dx,y+dy)==feature["rule"]
groups,isolated=components(g)
assert len(isolated)==127
assert all(not g.issue(i) for e in data["routes"] for i in (e["a"],e["b"]))
islands={"SHU-D01":"ShuNorth","SHU-D02":"ShuWest","SHU-D03":"ShuSouth","SHU-D04":"ShuCentral"}
east=[i for i,r in g.hubs.items() if r["district"].startswith(("JUS","SHU"))]
assert len(east)==70 and not set(east).intersection(isolated)
for i in east:
    p=g.cache[i]
    r=g.hubs[i]
    assert p["uv"]==[r["x"],r["y"]] and p["status"]=="ok" and not g.issue(i)
    assert p["land"]==islands.get(r["district"],"Tamra" if i=="JUS-022" else "Main")
assert [len(part) for part in groups["SHU"]]==[30]
assert [len(part) for part in groups[g.hubs["JUS-022"]["region"]]]==[40]
sea=[e for e in data["routes"] if e["kind"]=="해상항로"]
assert len(sea)==4 and all(e["review"] and not g.evaluate(e)["reason"] for e in sea)
assert all(g.evaluate(dict(e,kind="일반도로"))["reason"]=="다른 육지" for e in sea)
# Exercise automatic shipping separately from the existing sea routes.
data["routes"]=[e for e in data["routes"] if e not in sea]
data["ports"]=["SHU-004","SHU-028"]
g.build()
sea=Planner(g).connect(True)
assert len(sea)==1 and not g.evaluate(sea[0])["reason"]
data["ports"]=[]
assert g.evaluate(sea[0])["reason"]=="항구 미지정"

# A small synthetic district exercises exact cell corners and gates.
a,b=list(g.xy)[:2]
x,y=config['offsets']['Main']
x+=200
y+=130
g.xy.update({a:(x+.5,y+.5),b:(x+1.5,y+1.5)})
g.walls=[]
for j in (y,y+1):
    for i in (x,x+1):data["tiles"][f"{i},{j}"]="P"
e=dict(data["routes"][0],a=a,b=b,via=[],review=False,both=False,modes=["말"])
data["routes"]=[e]
g.build()
assert g.search(dict(a=a,b=b,mode="말"))["path"]==[a,b]
assert "error" in g.search(dict(a=b,b=a,mode="말"))
assert "error" in g.search(dict(a=a,b=b,mode="도보"))
data["tiles"][f"{x+1},{y}"]="C"
assert g.evaluate(e)["reason"]=="장애물 모서리"
assert g.evaluate(dict(e,via=[[x+1,y+1]]))["reason"]=="장애물 모서리"
data["tiles"][f"{x+1},{y}"]="P"
g.walls=[([x+1,y-2],[x+1,y+4])]
data["rules"]["B"]["open"]=True
e["kind"]="국경 통로"
assert g.evaluate(e)["reason"]=="지정 관문 외 통과"
data["gates"]=[[x+1,y+1]]
assert not g.evaluate(e)["reason"]
assert g.evaluate(dict(e,kind="일반도로"))["reason"]=="국경 성벽"
print("navigation checks passed")
