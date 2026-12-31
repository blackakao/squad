"""Map-unit graph. No player state or renderer dependency."""
import heapq, json, math, uuid
from collections import defaultdict, Counter
from functools import lru_cache
from pathlib import Path
from navigation_catalog import KINDS, FEATURES, BASE, STYLE, defaults, effective, profile, manage, exclude, validate_values

ROOT=Path(__file__).parent
ASSETS=ROOT/"assets/world3d"

def load(path):
    return json.loads(path.read_text("utf8"))

def check(ok,message):
    if not ok: raise ValueError(message)

def crosses(a,b,c,d):
    def side(p,q,r):
        return (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
    return (all(max(a[i],b[i])>=min(c[i],d[i]) and max(c[i],d[i])>=min(a[i],b[i]) for i in (0,1))
            and side(a,b,c)*side(a,b,d)<=0 and side(c,d,a)*side(c,d,b)<=0)

def on_segment(point,a,b):
    return math.dist(a,point)+math.dist(point,b)-math.dist(a,b)<1e-6

def cells(a,b):
    # Split at every grid boundary, including very short corner crossings.
    cuts={0,1}
    for x,y in zip(a,b):
        cuts.update((i-x)/(y-x) for i in range(int(min(x,y))+1,math.ceil(max(x,y))))
    cuts=sorted(cuts)
    for l,r in zip(cuts,cuts[1:]):
        yield tuple(int(x+(y-x)*(l+r)/2) for x,y in zip(a,b)),r-l

WIDTH,HEIGHT=load(ASSETS/"terrain.json")["frame"]

def valid_point(p):
    return len(p)==2 and all(0<=x<n for x,n in zip(p,(WIDTH,HEIGHT)))

@lru_cache(maxsize=1)
def _terrain_layers(path,mtime):
    grid=load(path)
    return tuple(bytes.fromhex(row) for row in grid["slope"]),tuple(grid["terrain"]),tuple(grid["land"])

def hub_coordinates(hubs):
    return {i:(round(r["x"]*WIDTH,9),round(r["y"]*HEIGHT,9)) for i,r in hubs.items()
            if all(isinstance(r.get(k),(int,float)) for k in ("x","y"))}


def path_distance(points):
    return sum(map(math.dist,points,points[1:]))


class Graph:
    def __init__(self,content,data):
        defaults(data)
        self.data=data
        path=ROOT/"data/world-grid.json"
        self.region_names={r["id"]:r["name"] for r in content["rows"] if r["type"]=="region"}
        self.district={r["id"]:r["name"] for r in content["rows"] if r["type"]=="district"}
        self.slope,self.grid,self.land=_terrain_layers(path,path.stat().st_mtime_ns)
        self.hubs={r["id"]:r for r in content["rows"] if r["type"]=="hub"}
        self.xy=hub_coordinates(self.hubs)
        self.cache={p["id"]:p for p in load(ASSETS/"settlements.json")["points"]}
        self.walls=[(a,b) for line in data["walls"] for a,b in zip(line,line[1:])]
        self.edges=defaultdict(list)
        self.info={}

    def cell(self,x,y):
        return self.data["tiles"].get(f"{x},{y}",self.grid[y][x])

    def continent(self,i):
        x,y=self.xy[i]
        return self.land[int(y)][int(x)]

    def issue(self,i):
        x,y=self.xy[i]
        if not valid_point((x,y)):return "범위 밖"
        p=self.cache.get(i)
        r=self.hubs[i]
        if p and p["uv"]==[r["x"],r["y"]] and p["status"]!="ok":return p["status"]
        key=self.cell(int(x),int(y))
        if any(on_segment((x,y),a,b) for a,b in self.walls):return "성벽 위"
        if key=="R":return "하천 내부"
        if key=="~" or self.continent(i)==" ":return "sea"
        t=self.data["rules"][key]
        return "" if t["open"] else t["name"]

    def evaluate(self,e):
        e=effective(self.data,e)
        fee=e["fee"]
        if e.get("access")=="통행료 필요" and e["condition"].isdecimal() and len(e["condition"])<=9:
            fee+=int(e["condition"])
        a,b=e["a"],e["b"]
        sea=e["kind"]=="해상항로"
        tunnel=e["kind"]=="지하통로"
        points=[self.xy[a],*e["via"],self.xy[b]]
        # A public crossing is approved for one endpoint pair and one location.
        # National boundaries need not coincide with a physical wall.
        passage=e.get("borderPass")
        public=(e["kind"]=="국경 통로" and isinstance(passage,dict)
                and passage.get("ends")==[a,b] and self.hubs[a]["region"]!=self.hubs[b]["region"]
                and valid_point(passage.get("point",[]))
                and any(on_segment(passage["point"],p,q) for p,q in zip(points,points[1:])))
        distance=path_distance(points)
        reason="" if e["open"] else "통행 중지"
        if not reason and not sea and self.hubs[a]["region"]!=self.hubs[b]["region"] and e["kind"]!="국경 통로":
            reason="국경 통로 미지정"
        if tunnel:
            surface={i for i in (a,b) if self.hubs[i]["layer"]!="지하"}
            if len(surface)==2:
                bore=self.data.get("bores",{}).get(e["id"])
                # Engineering approval is checked below, separately from player permits.
                if not bore or set(bore)!=surface or e["via"] or distance>22:
                    reason="산악 터널 승인 대상 아님"
            elif not surface<=set(self.data.get("entrances",[])):reason="지하 출입구 미지정"
        if not sea and not tunnel and not reason and valid_point(points[0]) and valid_point(points[-1]) and self.continent(a)!=self.continent(b):
            reason="다른 육지"
        if sea and not {a,b}<=set(self.data["ports"]):reason="항구 미지정"
        if not tunnel and any(self.hubs[i]["layer"]=="지하" for i in (a,b)):reason="지하통로 필요"
        for i in (a,b):
            if self.issue(i):reason=self.issue(i)
        conditions=set(filter(None,[e["condition"]]))
        allowed=set(e["modes"]) if e.get("modes") else None
        time=0
        previous=None
        crossings=[]
        in_river=False
        passed=set()
        for index,(p,q) in enumerate(zip(points,points[1:])):
            if reason:break
            hits=[(c,d) for c,d in self.walls if crosses(p,q,c,d)]
            if hits:
                for c,d in hits:
                    if not any(on_segment(gate,c,d) and on_segment(gate,p,q) for gate in self.data.get("gates",[])):
                        reason="지정 관문 외 통과";break
                if reason:break
                wall=self.data["rules"]["B"]
                # Closed walls admit only the expressly approved gate on this route.
                designated=public and passage["point"] in self.data.get("gates",[]) and all(
                    on_segment(passage["point"],c,d) and on_segment(passage["point"],p,q)
                    for c,d in hits)
                if e["kind"]!="국경 통로" or not (wall["open"] or designated):
                    reason="국경 성벽";break
                if wall["condition"]:conditions.add(wall["condition"])
                if wall["modes"]:
                    modes=set(wall["modes"])
                    allowed=modes if allowed is None else allowed & modes
                for c,d in hits:
                    gate=next(tuple(t) for t in self.data["gates"] if on_segment(t,c,d) and on_segment(t,p,q))
                    if gate not in passed:time+=1/(e["speed"]*wall["speed"])
                    passed.add(gate)
            water_seen=False
            dock_seen=False
            for (x,y),fraction in cells(p,q):
                if previous and x!=previous[0] and y!=previous[1] and not tunnel:
                    for u,v in ((x,previous[1]),(previous[0],y)):
                        side=self.cell(u,v)
                        if not self.data["rules"][side]["open"] or (side=="~")!=sea:
                            reason="장애물 모서리";break
                    if reason:break
                previous=x,y
                if not sea and not tunnel and self.land[y][x]!=self.continent(a):
                    reason="육지 이탈";break
                if tunnel and (self.land[y][x]!=self.continent(a) or self.cell(x,y) in "~LQ"):
                    reason="지하 수역 통과";break
                key="O" if tunnel else self.cell(x,y)
                if key=="R" and not in_river:crossings.append([x+.5,y+.5])
                in_river=key=="R"
                rule=self.data["rules"][key]
                dock=sea and key!="~" and rule["open"] and (
                    (x,y) in [tuple(map(int,self.xy[i])) for i in (a,b)] or
                    index in (0,len(points)-2) and math.dist(p,q)<=9 and
                    self.land[y][x]==self.continent(a if index==0 else b))
                if sea:
                    if index==0 and water_seen and dock or index>0 and dock_seen and key=="~":
                        reason="접안 구간 육지 횡단";break
                    water_seen|=key=="~"
                    dock_seen|=dock
                if not dock and (sea!=(key=="~") or not rule["open"]):
                    reason="해상 이탈" if sea else rule["name"];break
                if rule["condition"]:conditions.add(rule["condition"])
                if rule["modes"]:
                    modes=set(rule["modes"])
                    allowed=modes if allowed is None else allowed & modes
                time+=math.dist(p,q)*fraction/rule["speed"]/e["speed"]
        if not reason and e["kind"]=="국경 통로" and not (passed or public):reason="관문 미경유"
        if sea and not reason and not any(self.cell(x,y)=="~" for p,q in zip(points,points[1:]) for (x,y),_ in cells(p,q)):
            reason="해상 구간 없음"
        individual=e.get("id") in self.data.get("bores",{}) or sea and any("후보" in self.data.get("portKinds",{}).get(i,"") for i in (a,b))
        if not reason and not e["review"] and individual and not e.get("engineeringApproved"):
            reason="터널·부두 개별 검토 필요"
        if not reason and not e["review"] and crossings!=e.get("crossings",[]):reason="도하 지점 재검토"
        if e.get("access") in ("통행료 필요","평판 조건 필요") and not (e["condition"].isdecimal() and 0<len(e["condition"])<=9 and int(e["condition"])>0):reason="양의 정수 조건 필요"
        if e.get("access")=="통행 불가":reason="통행 불가"
        if e.get("access","자유 통행") not in ("자유 통행","통행 불가") and not e["condition"]:reason="조건 미지정"
        if (sea and self.hubs[a]["region"]!=self.hubs[b]["region"] or (e["kind"]=="국경 통로" and not public)) and not e["condition"]:reason="외교 조건 미지정"
        if allowed==set():reason="허용 수단 없음"
        return dict(fee=fee,risk=e["risk"],individual=individual,crossings=crossings,distance=round(distance,4),seconds=round(time,4) if not reason else None,
                    reason=reason,conditions=sorted(conditions),modes=None if allowed is None else sorted(allowed))

    def build(self):
        self.edges.clear()
        self.info.clear()
        for e in self.data["routes"]:
            i=e["id"]
            if not {e["a"],e["b"]}<=self.xy.keys():
                self.info[i]=dict(reason="거점 누락");continue
            self.info[i]=self.evaluate(e)
            self.edges[e["a"]].append((e["b"],e))
            if e["both"]:self.edges[e["b"]].append((e["a"],e))

    def search(self,cmd):
        start,end=cmd["a"],cmd["b"]
        # Developer itinerary only. Account travel still checks player_rows.
        plan=cmd.get("plan") is True
        check(start in self.xy and end in self.xy and start!=end,"서로 다른 거점을 선택하세요")
        strategy=cmd.get("strategy","최단시간")
        specified=cmd.get("ids",[]) if strategy=="지정 경로" else None
        if specified is not None:check(specified,"구간을 순서대로 지정하세요")
        queue=[(0,0,start,0,[start],[])]
        seen=set()
        blocked=Counter()
        lookup={e["id"]:e for e in self.data["routes"]}
        while queue:
            cost,time,a,distance,path,ids=heapq.heappop(queue)
            key=(a,len(ids) if specified else 0)
            if key in seen:continue
            seen.add(key)
            if a==end and (not specified or len(ids)==len(specified)):
                legs=[]
                permits=set()
                reputation={}
                modes=set()
                for src,dst,i in zip(path,path[1:],ids):
                    e=lookup[i]
                    t=self.info[i]
                    needed=set(t["conditions"])
                    if e.get("access") in ("통행료 필요","평판 조건 필요"):
                        value=effective(self.data,e)["condition"]
                        needed.discard(value)
                        if e["access"]=="평판 조건 필요":
                            region=self.hubs[dst]["region"]
                            reputation[region]=max(reputation.get(region,0),int(value))
                    permits.update(needed)
                    if t["modes"]:
                        modes.add(" 또는 ".join(t["modes"]))
                    via=e["via"] if e["a"]==src else e["via"][::-1]
                    legs.append(dict(id=i,a=src,b=dst,kind=self.data["routeTypes"][e["kind"]]["name"],
                        points=[self.xy[src],*via,self.xy[dst]],seconds=t["seconds"],distance=t["distance"],fee=t["fee"],risk=t["risk"]))
                return dict(path=path,ids=ids,legs=legs,distance=distance,seconds=time,fee=sum(l["fee"] for l in legs),
                            permits=sorted(permits),reputation=[dict(region=k,name=self.region_names.get(k,k),minimum=v) for k,v in reputation.items()],
                            modes=sorted(modes))
            for b,e in self.edges[a]:
                if specified and (len(ids)>=len(specified) or e["id"]!=specified[len(ids)]):continue
                t=self.info[e["id"]]
                reason=t["reason"]
                if not reason and e["review"] and (plan or not cmd.get("review")):reason="검토 중"
                required=set(t.get("conditions",[]))
                if e.get("access")=="통행료 필요":required.discard(effective(self.data,e)["condition"])
                if not reason and not plan and required-set(cmd.get("conditions",[])):reason="통행 조건 미충족"
                if not reason and t["modes"] is not None and (not plan or cmd.get("mode")) and cmd.get("mode") not in t["modes"]:reason="이동수단 제한"
                if reason:
                    blocked[reason]+=1
                    continue
                weight={"최단거리":t["distance"],"안전우선":t["risk"]}.get(strategy,t["seconds"])
                heapq.heappush(queue,(cost+weight,time+t["seconds"],b,distance+t["distance"],path+[b],ids+[e["id"]]))
        if plan:
            if specified:return dict(error="지정한 구간의 연결 순서와 통행 가능 여부를 확인하세요.")
            if cmd.get("mode") and "이동수단 제한" in blocked:
                return dict(error="선택한 이동수단으로 연결되는 개통 경로가 없습니다.")
            return dict(error="두 거점을 연결하는 개통 경로가 없습니다. 단절·통행 중지·방향을 확인하세요.")
        return dict(error="연결 경로 없음: "+(" / ".join(blocked) or "고립·단방향 또는 지정 순서 오류"))

def route_directory(content, data, hub=None):
    """List registered directions, including routes that cannot be travelled yet."""
    defaults(data)
    xy = hub_coordinates({r["id"]:r for r in content["rows"] if r["type"]=="hub"})
    result = []
    for e in data["routes"]:
        if hub is not None and hub not in (e["a"], e["b"]):
            continue
        style = data["routeTypes"][e["kind"]]
        distance = None
        if e["a"] in xy and e["b"] in xy:
            distance = round(path_distance([xy[e["a"]], *e["via"], xy[e["b"]]]), 4)
        for a,b in [(e["a"],e["b"])] + ([(e["b"],e["a"])] if e["both"] else []):
            if hub is not None and hub != a:
                continue
            status = "통행 중지" if not e["open"] else "검토 중" if e["review"] else "확정"
            result.append(dict(id="nav:"+e["id"], hub=a, destination=b,
                               name=style["name"], status=status, distance=distance,
                               color=style["color"], width=style["width"], dashed=style["dashed"]))
    return result


def player_rows(content,data,state):
    """Project confirmed departures into the existing travel/settlement contract."""
    rows=[r for r in content["rows"] if r["type"]!="route"]
    hub=state["hub"]
    departures=[e for e in data.get("routes",[]) if not e["review"] and e["open"]
                and (e["a"]==hub or e["both"] and e["b"]==hub)]
    if not departures:return rows
    graph=Graph(content,data)
    permits=set(state.get("permits",[]))
    for e in departures:
        if not {e["a"],e["b"]}<=graph.xy.keys():continue
        info=graph.evaluate(e)
        if info["reason"]:continue
        destination=e["b"] if hub==e["a"] else e["a"]
        mode="배" if e["kind"]=="해상항로" else "도보"
        if info["modes"] is not None and mode not in info["modes"]:continue
        required=set(info["conditions"])
        access=e.get("access","자유 통행")
        e=effective(data,e)
        fee=info["fee"]
        if access in ("통행료 필요","평판 조건 필요"):
            value=e["condition"]
            if not value.isdecimal() or len(value)>9:continue
            required.discard(value)
            if access=="평판 조건 필요" and state["rep"].get(graph.hubs[destination]["region"],0)<int(value):continue
        if required-permits or state["gold"]<fee:continue
        key="nav:"+e["id"]
        rows.append(dict(type="transport",id=key+":mode",name=data["routeTypes"][e["kind"]]["name"]+" · "+mode,factor=1,cost=fee,conditions=""))
        rows.append(dict(type="route",id=key,hub=hub,destination=destination,
                         path=e["via"] if hub==e["a"] else e["via"][::-1],
                         enabled=True,seconds=max(1,math.ceil(info["seconds"])),transports=[key+":mode"]))
    return rows

def execute(store,cmd):
    with store.lock:
        content=store.read("regions",{})
        if cmd["op"]=="nature":
            from navigation_catalog import save_nature
            return save_nature(store,content,cmd)
        data=store.read("world-navigation",{})
        graph=Graph(content,data)
        op=cmd["op"]
        from navigation_planner import Planner, proposals, ports, components
        if op=="preview":
            from navigation_planner import preview
            check(cmd["version"]==[content["version"],data["version"]],"변경됨: 지도를 다시 여세요")
            graph.build()
            return preview(graph,cmd["value"])
        if op=="search":
            graph.build()
            return graph.search(cmd)
        if op!="read":
            check(cmd["version"]==[content["version"],data["version"]],"변경됨: 지도를 다시 여세요")
            v=cmd.get("value")
            if op in ("profile","hubTypes","routeTypes","allowPair"):
                manage(graph,op,v)
            elif op=="apply":
                candidates=proposals(graph)
                check(v and set(v)<=candidates.keys(),"후보를 다시 확인하세요")
                for i in v:
                    x,y=candidates[i]["point"]
                    graph.hubs[i].update(x=x/WIDTH,y=y/HEIGHT)
                content["version"]+=1

            elif op=="batch":
                graph.build()
                ids=set(v["ids"])
                check(ids and ids<=graph.info.keys(),"경로 선택 필요")
                if v["action"]=="delete":
                    for e in data["routes"]:
                        if e["id"] in ids:exclude(data,e)
                    data["routes"]=[e for e in data["routes"] if e["id"] not in ids]
                elif v["action"]=="confirm":
                    for e in data["routes"]:
                        if e["id"] in ids and not graph.info[e["id"]]["reason"] and not graph.info[e["id"]]["individual"]:
                            e.update(review=False,crossings=graph.info[e["id"]]["crossings"])
                else:raise ValueError("일괄 명령 오류")
            elif op in ("detour","shipping","generate"):
                graph.build()
                planner=Planner(graph)
                planner.connect(op=="shipping")
                diagnostics=dict(planner.diagnostics)
            elif op=="gates":
                check(all(valid_point(t) and any(on_segment(t,a,b) for a,b in graph.walls) for t in v),"관문은 성벽 선 위에 지정하세요")
                data["gates"]=v
            elif op=="intentional":
                check(set(v)<=graph.xy.keys(),"거점 오류")
                data["intentional"]=v
            elif op=="ports":
                check(set(v)<=graph.xy.keys(),"없는 항구")
                available=ports(graph)
                check(all(not graph.issue(i) and i in available for i in set(v)-set(data["ports"])),"좌표와 접안 후보를 확인하세요")
                data["ports"]=v
            elif op=="walls":
                check(all(len(line)>=2 and all(valid_point(p) for p in line) for line in v),"국경 좌표 오류")
                data["walls"]=v
            elif op=="tile":
                check(valid_point(v["point"]) and v["key"] in data["rules"],"지형 오류")
                data["tiles"][",".join(map(str,map(int,v["point"])))]=v["key"]
            elif op in ("rule","route","delete"):
                if op!="delete":
                    check(0<v["speed"]<=1000 and 0<=v["risk"]<=100 and isinstance(v["open"],bool) and isinstance(v["condition"],str),"속도·위험도·조건 오류")
                if op=="rule":
                    check(v["key"] in data["rules"] and isinstance(v["modes"],list)
                          and all(isinstance(m,str) for m in v["modes"]),"유형 오류")
                    v["name"]=data["rules"][v["key"]]["name"]
                    data["rules"][v["key"]]=v
                else:
                    routes=data["routes"]
                    if v["id"]:
                        old=next(e for e in routes if e["id"]==v["id"])
                        if op=="delete" or not v["open"]:exclude(data,old)
                        routes.remove(old)
                    if op=="route":
                        check(all(isinstance(v[k],bool) for k in ("both","review")) and
                              {v["a"],v["b"]}<=graph.xy.keys() and v["kind"] in data["routeTypes"] and v["a"]!=v["b"] and all(valid_point(p) for p in v["via"]),"경로 오류")
                        check(isinstance(v.get("modes",[]),list) and all(isinstance(m,str) for m in v.get("modes",[])),"이동수단 오류")
                        if v["kind"]==KINDS[3]:check({v["a"],v["b"]}<=set(data["ports"]),"항구 지정 필요")
                        check(isinstance(v.get("name",""),str) and len(v.get("name",""))<=100,"경로 명칭 오류")
                        if not v["id"]:
                            v.update(review=True,source="manual")
                        check(not any({r["a"],r["b"]}=={v["a"],v["b"]} and r["kind"]==v["kind"] and (r["both"] or v["both"] or r["a"]==v["a"]) for r in routes),"중복 경로")
                        if v["id"] and old.get("source"):v["source"]=old["source"]
                        # Approval metadata is server-owned, not a client-supplied permit.
                        for field in ("borderPass","engineeringApproved"):
                            v.pop(field,None)
                            if v["id"] and field in old and (v["a"],v["b"],v["kind"])==(old["a"],old["b"],old["kind"]):
                                v[field]=old[field]
                        check(v.get("access","자유 통행") in ("자유 통행","조건부 통행","통행료 필요","특정 세력만 통행 가능","평판 조건 필요","탐험 조건 필요","통행 불가"),"통행 상태 오류")
                        check(set(v.get("overrides",[]))<=set(BASE)|set(STYLE),"상속 항목 오류")
                        validate_values(effective(data,v))
                        if v["open"] or not v["id"] or v["via"]!=old["via"] or (v["a"],v["b"],v["kind"])!=(old["a"],old["b"],old["kind"]):
                            probe=dict(v,review=True,open=True)
                            if probe.get("access")=="통행 불가":probe["access"]="자유 통행"
                            reason=graph.evaluate(probe)["reason"]
                            check(not reason,reason)
                        inspection=graph.evaluate(dict(v,review=True))
                        if inspection["individual"]:v["engineeringApproved"]=not v["review"]
                        if v["id"] and v["via"]==old["via"] and (v["a"],v["b"])==(old["a"],old["b"]):
                            for key in ("supply","corridor"):
                                if key in old:v[key]=old[key]
                        v["crossings"]=inspection["crossings"]
                        t=graph.evaluate(v)
                        check(v["review"] or not v["open"] or v.get("access")=="통행 불가" or not t["reason"],t["reason"])
                        v["id"]=v["id"] or uuid.uuid4().hex
                        routes.append(v)
            else:raise ValueError("명령 오류")
            if op!="apply":data["version"]+=1
            graph=Graph(content,data)
        graph.build()
        if op=="apply":
            store.save("regions",content)
        elif op!="read":
            store.save("world-navigation",data)
        groups,isolated=components(graph)
        return dict(diagnostics=diagnostics if op in ("shipping","detour","generate") else {},groups=groups,isolated=isolated,candidates=proposals(graph),portCandidates=ports(graph),data=data,info=graph.info,kinds=list(data["routeTypes"]),features=FEATURES,profiles={i:profile(data,graph.hubs[i]) for i in graph.xy},version=[content["version"],data["version"]],
                    issues={i:graph.issue(i) for i in graph.xy if graph.issue(i)})
