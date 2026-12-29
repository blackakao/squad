"""Map-unit graph. No player state or renderer dependency."""
import heapq, json, math, uuid
from collections import defaultdict, Counter
from functools import lru_cache
from pathlib import Path

ROOT=Path(__file__).parent
ASSETS=ROOT/"assets/world3d"
KINDS=["일반도로","산길","국경 통로","해상항로","지하통로","국가 간선도로","소로","순례길","탐험로"]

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

class Graph:
    def __init__(self,content,data):
        self.data=data
        path=ROOT/"data/world-grid.json"
        self.district={r["id"]:r["name"] for r in content["rows"] if r["type"]=="district"}
        self.slope,self.grid,self.land=_terrain_layers(path,path.stat().st_mtime_ns)
        self.hubs={r["id"]:r for r in content["rows"] if r["type"]=="hub"}
        self.xy={i:(round(r["x"]*WIDTH,9),round(r["y"]*HEIGHT,9)) for i,r in self.hubs.items() if all(isinstance(r.get(k),(int,float)) for k in ("x","y"))}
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
        if key=="~" or self.continent(i)==" ":return "sea"
        t=self.data["rules"][key]
        return "" if t["open"] else t["name"]

    def evaluate(self,e):
        a,b=e["a"],e["b"]
        sea=e["kind"]=="해상항로"
        tunnel=e["kind"]=="지하통로"
        points=[self.xy[a],*e["via"],self.xy[b]]
        distance=sum(map(math.dist,points,points[1:]))
        reason="" if e["open"] else "통행 중지"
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
                if e["kind"]!="국경 통로" or not wall["open"]:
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
                key="O" if tunnel else self.cell(x,y)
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
        if sea and not reason and not any(self.cell(x,y)=="~" for p,q in zip(points,points[1:]) for (x,y),_ in cells(p,q)):
            reason="해상 구간 없음"
        if allowed==set():reason="허용 수단 없음"
        return dict(distance=round(distance,4),seconds=round(time,4) if not reason else None,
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

    def generate(self):
        links={frozenset((e["a"],e["b"])) for e in self.data["routes"]}
        segments=[]
        for e in self.data["routes"]:
            if e["a"] in self.xy and e["b"] in self.xy:
                line=[self.xy[e["a"]],*e["via"],self.xy[e["b"]]]
                segments.extend(zip(line,line[1:]))
        candidates=set()
        good=[i for i in self.xy if i not in self.data.get("intentional",[]) and not self.issue(i) and self.hubs[i]["layer"]!="지하"]
        for a in good:
            for dist,b in heapq.nsmallest(8,((math.dist(self.xy[a],self.xy[b]),b) for b in good if b!=a)):
                if 0<dist<=45:candidates.add((dist,*sorted((a,b))))
        count=0
        for dist,a,b in sorted(candidates):
            if frozenset((a,b)) in links:continue
            p,q=self.xy[a],self.xy[b]
            e=dict(id=uuid.uuid4().hex,a=a,b=b,via=[],kind=KINDS[0],speed=1,risk=0,condition="",open=True,both=True,review=True)
            if self.evaluate(e)["reason"]:continue
            if any(p not in (c,d) and q not in (c,d) and crosses(p,q,c,d) for c,d in segments):continue
            segments.append((p,q))
            self.data["routes"].append(e)
            count+=1
        return count

    def search(self,cmd):
        start,end=cmd["a"],cmd["b"]
        check(start in self.xy and end in self.xy and start!=end,"서로 다른 거점을 선택하세요")
        queue=[(0,start,0,[start],[])]
        seen=set()
        blocked=Counter()
        while queue:
            time,a,distance,path,ids=heapq.heappop(queue)
            if a in seen:continue
            seen.add(a)
            if a==end:return dict(path=path,ids=ids,distance=round(distance,3),seconds=round(time,3))
            for b,e in self.edges[a]:
                t=self.info[e["id"]]
                reason=t["reason"]
                if e["review"] and not cmd.get("review"):reason="검토 중"
                elif not reason and set(t["conditions"])-set(cmd.get("conditions",[])):reason="통행 조건 미충족"
                elif not reason and t["modes"] is not None and cmd.get("mode") not in t["modes"]:reason="이동수단 제한"
                if reason:blocked[reason]+=1
                elif b not in seen:heapq.heappush(queue,(time+t["seconds"],b,distance+t["distance"],path+[b],ids+[e["id"]]))
        return dict(error="연결 경로 없음: "+(" / ".join(blocked) or "고립 또는 단방향"))

def execute(store,cmd):
    with store.lock:
        content=store.read("regions",{})
        data=store.read("world-navigation",{})
        graph=Graph(content,data)
        op=cmd["op"]
        from navigation_planner import Planner, proposals, ports, components
        if op=="search":
            graph.build()
            return graph.search(cmd)
        if op!="read":
            check(cmd["version"]==[content["version"],data["version"]],"변경됨: 지도를 다시 여세요")
            v=cmd.get("value")
            if op=="apply":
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
                    data["routes"]=[e for e in data["routes"] if e["id"] not in ids]
                elif v["action"]=="confirm":
                    for e in data["routes"]:
                        if e["id"] in ids and not graph.info[e["id"]]["reason"]:e["review"]=False
                else:raise ValueError("일괄 명령 오류")
            elif op in ("detour","shipping"):
                graph.build()
                Planner(graph).connect(op=="shipping")
            elif op=="gates":
                check(all(valid_point(t) and any(on_segment(t,a,b) for a,b in graph.walls) for t in v),"관문은 성벽 선 위에 지정하세요")
                data["gates"]=v
            elif op=="intentional":
                check(set(v)<=graph.xy.keys(),"거점 오류")
                data["intentional"]=v
            elif op=="generate":graph.generate()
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
                        routes.remove(old)
                    if op=="route":
                        check(all(isinstance(v[k],bool) for k in ("both","review")) and
                              {v["a"],v["b"]}<=graph.xy.keys() and v["kind"] in KINDS and v["a"]!=v["b"] and all(valid_point(p) for p in v["via"]),"경로 오류")
                        check(isinstance(v.get("modes",[]),list) and all(isinstance(m,str) for m in v.get("modes",[])),"이동수단 오류")
                        if v["kind"]==KINDS[3]:check({v["a"],v["b"]}<=set(data["ports"]),"항구 지정 필요")
                        t=graph.evaluate(v)
                        check(v["review"] or not v["open"] or not t["reason"],t["reason"])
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
        return dict(groups=groups,isolated=isolated,candidates=proposals(graph),portCandidates=ports(graph),data=data,info=graph.info,kinds=KINDS,version=[content["version"],data["version"]],
                    issues={i:graph.issue(i) for i in graph.xy if graph.issue(i)})
