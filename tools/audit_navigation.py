"""Run from the project root: python -m tools.audit_navigation."""
from collections import Counter,defaultdict
from navigation import ROOT,ASSETS,Graph,load

content=load(ROOT/"data/regions.json")
data=load(ROOT/"data/world-navigation.json")
g=Graph(content,data)
g.build()
hubs=[r for r in content["rows"] if r["type"]=="hub"]
points=load(ASSETS/"settlements.json")["points"]
def duplicates(rows):
    return [i for i,n in Counter(r["id"] for r in rows).items() if n>1]

issues={i:g.issue(i) for i in g.xy if g.issue(i)}
regions={r["id"]:r["name"] for r in content["rows"] if r["type"]=="region"}
countries=defaultdict(set)
for i,r in g.hubs.items():countries[r["region"]].add(i)
links=defaultdict(set)
internal=Counter()
invalid=[]
for e in data["routes"]:
    a,b=e["a"],e["b"]
    if g.info[e["id"]]["reason"]:
        invalid.append(e["id"])
        continue
    links[a].add(b)
    links[b].add(a)
    if g.hubs[a]["region"]==g.hubs[b]["region"]:internal[g.hubs[a]["region"]]+=1

def components(ids):
    left=set(ids)
    sizes=[]
    while left:
        stack=[left.pop()]
        size=0
        while stack:
            i=stack.pop()
            size+=1
            neighbors=links[i]&left
            left-=neighbors
            stack.extend(neighbors)
        sizes.append(size)
    return sorted(sizes,reverse=True)

isolated=sorted(set(g.xy)-links.keys())
explore=sum(r["kind"]=="탐험지역" for r in hubs)
stale=[i for i,p in g.cache.items() if i in g.hubs and (p["uv"]!=[g.hubs[i]["x"],g.hubs[i]["y"]] or p["layer"]!=g.hubs[i]["layer"])]
lines=["# 이동망 정적 검증","",
       f"일반 {len(hubs)-explore} (탐험거점 포함), 탐험지역 {explore}, 3D {len(points)}, 예약 {len(content['reservations'])}.",
       f"3D 누락 {sorted(g.xy.keys()-g.cache.keys())}, 초과 {sorted(g.cache.keys()-g.xy.keys())}, 중복(원본/3D) {duplicates(hubs)} / {duplicates(points)}, 좌표·레이어 캐시 불일치 {stale}.",
       f"검토 좌표 {len(issues)}: {dict(Counter(issues.values()))}. 절벽은 격자 중심과 실제 표면 판정 차이.",
       f"경로 {len(data['routes'])}, 검토 중 {sum(e['review'] for e in data['routes'])}, 차단 {len(invalid)}, 전체 고립 {len(isolated)}.",
       "","검토 경로 포함, 통행 조건·방향을 무시한 약연결 기준. 국내 연결망은 국외 경유 제외, 고립은 국외 연결 포함.","",
       "|국가·세력|거점|국내 경로|국내 연결망 수|최대 연결망 거점|고립|","|---|---:|---:|---:|---:|---:|"]
for k,ids in countries.items():
    sizes=components(ids)
    lines.append(f"|{regions[k]}|{len(ids)}|{internal[k]}|{len(sizes)}|{sizes[0]}|{len(ids & set(isolated))}|")
lines+=["","## 경로 테스트",""]
for review in (True,False):
    result=g.search(dict(a="PRAGA-001",b="PRAGA-010",review=review))
    result.pop("ids",None)
    lines.append(f"- 검토 포함 {review}: {result}")
lines+=["","## 고립 거점","",", ".join(isolated),"","## 좌표 검토","","|ID|이름|사유|","|---|---|---|"]
lines.extend(f"|{i}|{g.hubs[i]['name']}|{reason}|" for i,reason in issues.items())
(ROOT/"exports/world3d/navigation.md").write_text("\n".join(lines)+"\n","utf8")
print("\n".join(lines[:6]))
