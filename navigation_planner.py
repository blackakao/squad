"""Review-only terrain routing and settlement suggestions."""
from collections import defaultdict
from math import dist, hypot
from heapq import heappop, heappush
from uuid import uuid4
from region_store import is_capital
from navigation import WIDTH, HEIGHT, cells, crosses, valid_point

def tile(p):
    return tuple(map(int,p))

def center(p):
    return (p[0]+.5,p[1]+.5)

def nearby(p,r):
    x,y=tile(p)
    return sorted(((i,j) for i in range(max(0,x-r),min(WIDTH,x+r+1))
                   for j in range(max(0,y-r),min(HEIGHT,y+r+1))),key=lambda t:dist(center(t),p))

def proposals(g):
    result={}
    occupied=list(g.xy.values())
    walls={t for a,b in g.walls for t,_ in cells(a,b)}
    accessible={}
    def outlet(src):
        if src in accessible:return accessible[src]
        stack=[src];seen=set()
        while stack and len(seen)<64:
            t=stack.pop()
            if t in seen or t in walls or not valid_point(t):continue
            x,y=t
            k=g.cell(x,y)
            if k=="~" or not g.data["rules"][k]["open"]:continue
            seen.add(t)
            stack.extend(((x+1,y),(x-1,y),(x,y+1),(x,y-1)))
        for t in seen:accessible[t]=len(seen)>=64
        return len(seen)>=64
    for i,p in g.xy.items():
        reason=g.issue(i)
        if not reason:continue
        underground=g.hubs[i]["layer"]=="지하"
        coast=not underground and any(g.cell(*t)=="~" for t in nearby(p,3))
        fallback=None
        for x,y in nearby(p,15):
            q=center((x,y))
            if g.land[y][x]==" " or not g.data["rules"][g.cell(x,y)]["open"] or g.cell(x,y) in "~R":continue
            if g.continent(i)!=" " and g.continent(i)!=g.land[y][x]:continue
            if any(dist(q,t)<.55 for t in occupied if t!=p):continue
            if any(crosses(p,q,c,d) for c,d in g.walls):continue
            if not underground:
                if not any(g.cell(u,v) not in "~CL" for u,v in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):continue
                if g.hubs[i]["region"]=="MOUNT" and not any(g.cell(*t) in "MCSH" for t in nearby(q,3)):continue
                if coast and not any(g.cell(*t)=="~" for t in nearby(q,4)):continue
            if fallback and dist(p,q)>fallback["distance"]+(8 if g.hubs[i]["region"]=="MOUNT" else 3):break
            candidate=dict(old=p,point=q,distance=round(dist(p,q),3),reason=reason,layer=g.hubs[i]["layer"])
            if not underground and not outlet((x,y)):
                fallback=fallback or dict(candidate,enclosed=True)
                continue
            fallback=candidate
            break
        if fallback:
            result[i]=fallback
            occupied.append(fallback["point"])
    return result

def ports(g):
    result={}
    # Reuse already vetted water approaches instead of cutting a diagonal across a pier.
    approaches={}
    for e in g.data["routes"]:
        if e["kind"]=="해상항로" and e["open"] and e["via"] and not g.info.get(e["id"],{}).get("reason"):
            for i,q in ((e["a"],e["via"][0]),(e["b"],e["via"][-1])):
                if i in g.xy and dist(g.xy[i],q)<=9 and g.cell(*tile(q))=="~":approaches[i]=tile(q)
    for i,p in g.xy.items():
        r=g.hubs[i]
        if r["layer"]=="지하":continue
        text=r["name"]+" "+g.district.get(r.get("district"),"")+" "+r.get("description","")
        designated=g.data.get("portKinds",{}).get(i)
        if not designated and i not in g.data["ports"] and not any(w in text for w in ("항만","하펜","하버","킹스포트","어촌","무역항","선착장","항구")):continue
        sea=approaches.get(i) or next((t for t in nearby(p,6) if g.cell(*t)=="~"),None)
        if not sea:continue
        kind="일반 항구"
        for key,words in [("탐험용 상륙기지","탐험 봉인"),("군사 항구","군사 해군 방위 요새"),("주요 무역항","무역 상업 국제 항만"),("어촌·소규모 항구","어촌 어업 포구")]:
            if any(w in text for w in words.split()) or key.startswith("탐험") and r["layer"]=="탐험":
                kind=key;break
        result[i]=dict(kind=designated or kind,shore=center(sea),distance=round(dist(p,center(sea)),2))
    return result

def components(g):
    links=defaultdict(set)
    for e in g.data["routes"]:
        if not g.info[e["id"]]["reason"]:
            links[e["a"]].add(e["b"])
            links[e["b"]].add(e["a"])
    groups=defaultdict(list)
    left=set(g.xy)
    while left:
        i=min(left)
        country=g.hubs[i]["region"]
        stack=[i];part=set()
        while stack:
            a=stack.pop()
            if a not in left:continue
            left.remove(a);part.add(a)
            stack.extend(b for b in links[a] if g.hubs[b]["region"]==country)
        groups[country].append(sorted(part))
    for parts in groups.values():parts.sort(key=len,reverse=True)
    return groups,sorted(i for i in g.xy if not links[i])

class Planner:
    def __init__(self,g):
        self.g=g
        self.diagnostics=defaultdict(int)
        self.roads=set()
        self.zones={}
        self.serial=0
        self.blocked=set()
        for a,b in g.walls:
            self.blocked.update(t for t,_ in cells(a,b))
        for e in g.data["routes"]:
            if not g.info[e["id"]]["reason"] and e["kind"] not in ("해상항로","지하통로"):self.track(e)

    def track(self,e):
        line=[self.g.xy[e["a"]],*e["via"],self.g.xy[e["b"]]]
        for a,b in zip(line,line[1:]):self.roads.update(t for t,_ in cells(a,b))

    def zone(self,src):
        if src in self.zones:return self.zones[src]
        self.serial+=1
        g=self.g
        stack=[src]
        land=g.land[src[1]][src[0]]
        while stack:
            t=stack.pop()
            if t in self.zones or t in self.blocked or not valid_point(t):continue
            x,y=t
            k=g.cell(x,y)
            if g.land[y][x]!=land or k=="~" or not g.data["rules"][k]["open"]:continue
            self.zones[t]=self.serial
            stack.extend(((x+1,y),(x-1,y),(x,y+1),(x,y-1)))
        return self.zones.get(src)

    def find(self,start,end,sea=False):
        g=self.g
        self.failure="지형 단절"
        src,dst=tile(start),tile(end)
        if not sea and (not self.zone(src) or self.zone(src)!=self.zone(dst)):return None
        land=g.land[src[1]][src[0]]
        rules=g.data["rules"]
        # Octile distance is exact in unobstructed 8-way water. Land keeps the
        # discounted bound so a cheaper road can still win over a straight path.
        scale=1/rules["~"]["speed"] if sea else .65/max(r["speed"] for r in rules.values())
        def estimate(t):
            dx,dy=abs(t[0]-dst[0]),abs(t[1]-dst[1])
            return (1.6 if sea else 1)*scale*(max(dx,dy)+.4142135623730951*min(dx,dy))
        def cost(t):
            x,y=t
            if not valid_point(t) or t in self.blocked:return 0
            key=g.cell(x,y)
            if (key=="~")!=sea or not sea and g.land[y][x]!=land:return 0
            rule=rules[key]
            if not rule["open"]:return 0
            return (4 if key=="R" else 1.6 if key in "DIJ" else 1)*(1+(g.slope[y][x]/35)**2)*(.65 if t in self.roads else 1)/rule["speed"]
        queue=[(0,0,src)]
        best={src:0};prev={}
        while queue and len(best)<(180000 if sea else 9000):
            _,v,t=heappop(queue)
            if v!=best[t]:continue
            if t==dst:
                path=[t]
                while t!=src:
                    t=prev[t];path.append(t)
                path.reverse()
                # Keep turns, round corners inside the center cell.
                line=[center(src)]
                for a,b,c in zip(path,path[1:],path[2:]):
                    if all(a[j]+c[j]==2*b[j] for j in (0,1)):continue
                    for n in (a,c):line.append([b[j]+.5+.22*(n[j]-b[j]) for j in (0,1)])
                line.append(center(dst))
                return line,any(g.cell(*p) in "MHSC" for p in path)
            x,y=t
            for dx,dy in ((1,0),(0,1),(-1,0),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)):
                n=x+dx,y+dy
                w=cost(n)
                if not w or dx*dy and not (cost((x+dx,y)) and cost((x,y+dy))):continue
                new=v+w*hypot(dx,dy)
                if new<best.get(n,float("inf")):
                    best[n]=new;prev[n]=t
                    heappush(queue,(new+estimate(n),new,n))
        if queue:self.failure="연산 한도"
        return None

    def connect(self,sea=False):
        g=self.g
        parts,_=components(g)
        excluded=set(g.data.get("intentional",[]))
        docks=ports(g) if sea else {}
        good=[i for i in g.xy if not g.issue(i) and i not in excluded and
              (not sea or i in docks and i in g.data["ports"])]
        parent={i:i for i in g.xy}
        def root(i):
            while parent[i]!=i:
                parent[i]=parent[parent[i]];i=parent[i]
            return i
        for groups in parts.values():
            for group in groups:
                for i in group:parent[i]=group[0]
        if sea:
            for e in g.data["routes"]:
                if e["kind"]=="해상항로" and not g.info[e["id"]]["reason"]:
                    parent[root(e["a"])]=root(e["b"])
        existing={frozenset([e["a"],e["b"]]) for e in g.data["routes"]}
        existing.update(frozenset(pair) for pair in g.data["excludedPairs"])
        pairs=[]
        for j,a in enumerate(good):
            for b in good[:j]:
                if root(a)==root(b) or frozenset([a,b]) in existing:continue
                if not sea and (g.hubs[a]["region"]!=g.hubs[b]["region"] or g.continent(a)!=g.continent(b)):continue
                length=dist(g.xy[a],g.xy[b])
                priority=any(is_capital(g.hubs[i]) or i in g.data["ports"] for i in (a,b))
                if not sea and length>=90:self.diagnostics["탐색 범위 초과"]+=1
                if sea or length<90:pairs.append((length*(.6 if priority else 1),a,b))
        added=[]
        failures=defaultdict(int)
        for _,a,b in sorted(pairs):
            if root(a)==root(b):continue
            r,s=g.hubs[a],g.hubs[b]
            tunnel="지하" in (r["layer"],s["layer"])
            if tunnel and r["layer"]!=s["layer"] and dist(g.xy[a],g.xy[b])>30:continue
            if tunnel and any(g.hubs[i]["layer"]!="지하" and i not in g.data.get("entrances",[]) for i in (a,b)):continue
            via=[]
            kind="지하통로"
            if not tunnel:
                if not sea and self.zone(tile(g.xy[a]))!=self.zone(tile(g.xy[b])):
                    self.diagnostics["지형 단절"]+=1;continue
                if max(failures[a],failures[b])>=4:
                    self.diagnostics["재시도 한도"]+=1;continue
                result=self.find(docks[a]["shore"] if sea else g.xy[a],docks[b]["shore"] if sea else g.xy[b],sea)
                if not result:
                    self.diagnostics[self.failure]+=1
                    failures[a]+=1;failures[b]+=1;continue
                via,mountain=result
                kind=("해상항로" if sea else "산길" if mountain or r["region"]=="MOUNT" else
                      "탐험로" if r["layer"]=="탐험" else "순례길" if r["region"]=="HOLY" else
                      "국가 간선도로" if is_capital(r) or is_capital(s) else "소로")
            e=dict(id=uuid4().hex,a=a,b=b,kind=kind,via=via,review=True,open=True,
                   condition="외교 허가" if r["region"]!=s["region"] else "",both=True,modes=[],risk=0,speed=1,source="A*" if not tunnel else "지하 후보")
            info=g.evaluate(e)
            if info["reason"]:
                self.diagnostics[info["reason"]]+=1;continue
            if info["crossings"]:e["crossings"]=info["crossings"]
            e["source"]="교통망 보강"
            parent[root(a)]=root(b)
            added.append(e)
            if not sea and not tunnel:self.track(e)
        g.data["routes"].extend(added)
        return added

def preview(g,v):
    """Route each user-supplied leg independently, never persist a failed chord."""
    from navigation import check
    a,b=v["a"],v["b"]
    check(a!=b and {a,b}<=g.xy.keys(),"서로 다른 두 거점을 선택하세요")
    check(v["kind"] in g.data["routeTypes"],"없는 경로 종류")
    via=v.get("via",[])
    check(all(valid_point(p) for p in via),"경유점 범위 오류")
    sea=v["kind"]=="해상항로"
    if v["kind"] not in ("지하통로","국경 통로"):
        start,end=g.xy[a],g.xy[b]
        if sea:
            docks=ports(g)
            check({a,b}<=docks.keys() and {a,b}<=set(g.data["ports"]),"항구 미지정")
            start,end=docks[a]["shore"],docks[b]["shore"]
        planner=Planner(g)
        line=[]
        for index,(p,q) in enumerate(zip([start,*via],[*via,end])):
            check((g.cell(*tile(p))=="~")==sea and (g.cell(*tile(q))=="~")==sea,"경유점 지형 불일치")
            found=planner.find(p,q,sea)
            check(found,planner.failure)
            line.extend(found[0])
            if index<len(via):line.append(q)
        via=line
    candidate=dict(v,via=via,open=True,review=True)
    info=g.evaluate(candidate)
    check(not info["reason"],info["reason"])
    return dict(via=via,info=info)
