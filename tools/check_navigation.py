"""Non-persistent checks: python -m tools.check_navigation"""
from navigation import ROOT, Graph, load, player_rows
from navigation_planner import Planner, proposals, components

data=load(ROOT/"data/world-navigation.json")
g=Graph(load(ROOT/"data/regions.json"),data)
g.build()
assert len(g.info)==len(data["routes"])
# Tamra's inland links remain visible for review, never traversable.
blocked=[e for e in data["routes"] if g.info[e["id"]]["reason"]]
assert all(g.info[e["id"]]["reason"]=="국경 통로 미지정" for e in blocked if e["open"])
blocked=[e for e in blocked if not e["open"]]
assert len(blocked)==4
assert {e["a"] for e in blocked}=={"JUS-019","JUS-017","JUS-013","JUS-021"}
assert all(e["b"]=="JUS-022" and e["review"] and
           g.info[e["id"]]["reason"]=="통행 중지" for e in blocked)
assert not proposals(g)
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
assert not isolated and all(len(v)==1 for v in groups.values())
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
assert len(sea)==20 and all(not g.evaluate(e)["reason"] for e in sea)
for e in data["routes"]:
    info=g.info[e["id"]]
    if not e["review"]:
        assert not info["reason"] and e["crossings"]==info["crossings"]
        assert not info["individual"] or e.get("engineeringApproved")
assert all(g.evaluate(dict(e,kind="일반도로"))["reason"] in ("다른 육지","국경 통로 미지정","바다","육지 이탈","장애물 모서리") for e in sea)
# User offers are generated from server state, never developer search overrides.
content=load(ROOT/"data/regions.json")
edge=next(e for e in data["routes"] if e["kind"]=="일반도로" and not g.info[e["id"]]["reason"])
state=dict(hub=edge["a"],rep={},gold=4)
def offers(**changes):
    network=dict(data,routes=[dict(edge,**changes)])
    return [r for r in player_rows(content,network,state) if r["type"]=="route"]
assert not offers(review=True) and not offers(review=False,open=False)
assert offers(review=False)[0]["destination"]==edge["b"]
assert not offers(review=False,access="통행료 필요",condition="5")
assert offers(review=False,access="통행료 필요",condition="4")
assert not offers(review=False,access="평판 조건 필요",condition="1")
assert not offers(review=False,access="특정 세력만 통행 가능",condition="허가")
assert not offers(review=False,modes=["배"])
assert all(not g.info[e["id"]]["reason"] for e in data["routes"] if e["id"] in data["bores"])

approved_ports={"NAV-017","TEO-051","UNION-003"}
assert all("후보" not in data["portKinds"][i] for i in approved_ports)
opened=[e for e in sea if e["b"] in approved_ports]
assert {e["b"] for e in opened}==approved_ports
for route in opened:
    assert route["engineeringApproved"] and not route["review"]
    for hub in (route["a"],route["b"]):
        for allowed in (True,False):
            user=dict(hub=hub,rep={},gold=0,permits=[route["condition"]] if allowed else [])
            assert any(r["id"]=="nav:"+route["id"] for r in player_rows(content,data,user))==allowed
for route in data["routes"]:
    if route.get("borderPass") and route["open"] and not route["review"]:
        assert not g.evaluate(route)["reason"]
        assert g.evaluate(dict(route,borderPass=None))["reason"]
        if route["borderPass"]["point"] in data.get("gates",[]):
            saved=data["gates"]
            data["gates"]=[]
            assert g.evaluate(route)["reason"]=="지정 관문 외 통과"
            data["gates"]=saved
    if route["id"] in data["bores"] and not route["review"]:
        assert g.evaluate(dict(route,engineeringApproved=False))["reason"]=="터널·부두 개별 검토 필요"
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
e=dict(data["routes"][0],a=a,b=b,kind="일반도로",access="자유 통행",condition="",via=[],review=False,both=False,modes=["말"],crossings=[])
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
e.update(kind="국경 통로",condition="관문 허가")
assert g.evaluate(e)["reason"]=="지정 관문 외 통과"
data["gates"]=[[x+1,y+1]]
assert not g.evaluate(e)["reason"]
assert g.evaluate(dict(e,kind="일반도로"))["reason"]=="국경 성벽"
print("navigation checks passed")
