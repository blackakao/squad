"""Non-persistent checks: python -m tools.check_navigation"""
from navigation import ROOT, Graph, load
from navigation_planner import Planner, proposals, components

data=load(ROOT/"data/world-navigation.json")
g=Graph(load(ROOT/"data/regions.json"),data)
g.build()
assert len(g.info)==len(data["routes"])
assert not any(t["reason"] for t in g.info.values())
assert len(proposals(g))==128
assert len(components(g)[1])==138
assert all(not g.issue(i) for e in data["routes"] for i in (e["a"],e["b"]))
data["ports"]=["SHU-004","SHU-028"]
sea=Planner(g).connect(True)
assert len(sea)==1 and not g.evaluate(sea[0])["reason"]
data["ports"]=[]
assert g.evaluate(sea[0])["reason"]=="항구 미지정"

# A small synthetic district exercises exact cell corners and gates.
a,b=list(g.xy)[:2]
g.xy.update({a:(200.5,130.5),b:(201.5,131.5)})
g.walls=[]
for y in (130,131):
    for x in (200,201):data["tiles"][f"{x},{y}"]="P"
e=dict(data["routes"][0],a=a,b=b,via=[],review=False,both=False,modes=["말"])
data["routes"]=[e]
g.build()
assert g.search(dict(a=a,b=b,mode="말"))["path"]==[a,b]
assert "error" in g.search(dict(a=b,b=a,mode="말"))
assert "error" in g.search(dict(a=a,b=b,mode="도보"))
data["tiles"]["201,130"]="C"
assert g.evaluate(e)["reason"]=="장애물 모서리"
assert g.evaluate(dict(e,via=[[201,131]]))["reason"]=="장애물 모서리"
data["tiles"]["201,130"]="P"
g.walls=[([201,128],[201,134])]
data["rules"]["B"]["open"]=True
e["kind"]="국경 통로"
assert g.evaluate(e)["reason"]=="지정 관문 외 통과"
data["gates"]=[[201,131]]
assert not g.evaluate(e)["reason"]
assert g.evaluate(dict(e,kind="일반도로"))["reason"]=="국경 성벽"
print("navigation checks passed")
