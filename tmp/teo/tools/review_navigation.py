"""Compare the original review roads, current graph and a non-persistent correction preview."""
from copy import deepcopy
from collections import Counter
from navigation import WIDTH, HEIGHT, ROOT, Graph, load, KINDS
from navigation_planner import Planner, components, ports, proposals, tile

content=load(ROOT/"data/regions.json")
data=load(ROOT/"data/world-navigation.json")
def build(rows,network):
    g=Graph(rows,network)
    g.build()
    return g

base=build(content,dict(data,routes=[e for e in data["routes"] if not e.get("source")]))
now=build(content,data)
fixes=proposals(now)
preview=deepcopy(content)
for r in preview["rows"]:
    if r["id"] in fixes:
        x,y=fixes[r["id"]]["point"]
        r.update(x=x/WIDTH,y=y/HEIGHT)
sim=build(preview,deepcopy(data))
Planner(sim).connect()
sim=build(preview,sim.data)
graphs=[base,now,sim]
groups=[components(g) for g in graphs]
regions={r["id"]:r["name"] for r in content["rows"] if r["type"]=="region"}
def reachable(g):
    seen=set()
    stack=[i for i,r in g.hubs.items() if r["layer"]!="지하"]
    while stack:
        i=stack.pop()
        if i in seen:continue
        seen.add(i)
        stack.extend(j for j,e in g.edges[i] if not g.info[e["id"]]["reason"])
    return sorted(g.xy.keys()-seen)

lines=["# 이동망 2.5차 · 2026-12-29","",
       "기존은 자동 보강 전 원본 도로 기준입니다. 예상은 좌표 후보 전체 적용 후 A* 재실행한 메모리 사본이며 저장하지 않습니다. 검토 경로 포함, 국내 연결망 수는 단일 거점 포함 약연결 기준입니다.",
       "","|항목|기존|현재|예상|","|---|---:|---:|---:|"]
def row(label,values):
    lines.append("|"+label+"|"+"|".join(map(str,values))+"|")
row("거점",[len(g.xy) for g in graphs])
row("좌표 검토",[sum(bool(g.issue(i)) for i in g.xy) for g in graphs])
row("고립",[len(ids) for _,ids in groups])
row("국내 연결망 합계",[sum(map(len,parts.values())) for parts,_ in groups])
row("경로",[len(g.data["routes"]) for g in graphs])
for k in KINDS:row(k,[sum(e["kind"]==k for e in g.data["routes"]) for g in graphs])
row("검토",[sum(e["review"] for e in g.data["routes"]) for g in graphs])
row("확정",[sum(not e["review"] for e in g.data["routes"]) for g in graphs])
row("차단",[sum(bool(t["reason"]) for t in g.info.values()) for g in graphs])
row("항구 후보",[0,len(ports(now)),len(ports(sim))])
row("항구 확정",[len(g.data["ports"]) for g in graphs])
row("지상에서 도달 불가한 지하 거점",[len(reachable(g)) for g in graphs])
lines+=["","## 국내 연결망 수와 현재 주요망","","|국가|기존|현재|예상|현재 최대망 거점 수|","|---|---:|---:|---:|---:|"]
for k in groups[1][0]:
    row(regions[k],[len(parts[k]) for parts,_ in groups]+[len(groups[1][0][k][0])])
lines+=["","## 미해결 거점","","고립 또는 주요망 밖의 모든 거점입니다. 권역 경계 폴리곤이 없어 소속 ID를 유지하고 성벽을 넘지 않는 후보를 계산했습니다. 좌표 단위는 지도 단위이며 지하 후보는 지상 출구 기준입니다.",
        "","|ID|명칭|상태|원인|개선안|","|---|---|---|---|---|"]
pl=Planner(now)
for k,parts in groups[1][0].items():
    for part in parts:
        for i in part:
            if part==parts[0] and i not in groups[1][1]:continue
            r=now.hubs[i]
            cause=now.issue(i)
            action="좌표 검토 후 우회 재생성"
            if i in data.get("intentional",[]):cause,action="의도적 고립","유지"
            elif not cause:
                if r["layer"]=="지하":cause,action="지상 출구 미연결","성벽·지하 출입구 배치 검토"
                elif all(now.continent(j)!=now.continent(i) for j in parts[0]):cause,action="육지 분리","항구·접안 지점 지정"
                elif not any(pl.zone(tile(now.xy[i]))==pl.zone(tile(now.xy[j])) for j in parts[0]):
                    cause,action="통행 격자 단절","산길·관문 후보 검토"
                else:cause,action="자동 탐색 범위 내 연결 실패","중간점 수동 지정"
            row(i,[r["name"],"고립" if i in groups[1][1] else "분리망",cause,action])
lines+=["","## 좌표 비교","","|ID|명칭|기존|후보|이동 거리|비고|","|---|---|---|---|---:|---|"]
for i,c in fixes.items():
    row(i,[now.hubs[i]["name"],[round(v,3) for v in c["old"]],c["point"],c["distance"],"주변 통로 제한" if c.get("enclosed") else c["layer"]])
lines+=["","## 항구 후보","","분류는 명칭·권역·설명과 해안 거리 기반 제안입니다. 확정 전 접안 선형 검토가 필요합니다.","","|ID|명칭|유형|해안 거리|좌표 검토|","|---|---|---|---:|---|"]
for i,c in ports(now).items():row(i,[now.hubs[i]["name"],c["kind"],c["distance"],now.issue(i)])
lines+=["","## 차단 경로","","|ID|양 끝점|사유|개선안|","|---|---|---|---|"]
for e in data["routes"]:
    if now.info[e["id"]]["reason"]:
        row(e["id"],[now.hubs[e["a"]]["name"]+" → "+now.hubs[e["b"]]["name"],now.info[e["id"]]["reason"],"중간점 또는 통행 조건 재검토"])
(ROOT/"exports/world3d/navigation-review.md").write_text("\n".join(lines)+"\n","utf8")
print("\n".join(lines[:23]+[l for l in lines if l.startswith("|퓐프크로넨")]))
