"""python place_facilities.py [--apply] — run offline, from the project root."""
import argparse
import heapq
import math
import re
from collections import defaultdict, Counter
from html import escape
from pathlib import Path

import fatigue
from facility_rules import LABEL, RULES, TEMPLATES, DUNGEONS, policy, size, L,S,M,E,T,C,B,F,A,Q,O,D
from navigation import Graph
from region_store import RegionStore, validate, require
from user_store import UserStore

ROOT=Path(__file__).resolve().parent
store=RegionStore(ROOT/"data")
read=store.read


def network(content):
    graph=Graph(content,read("world-navigation",{}))
    roads=defaultdict(set)
    reverse=defaultdict(list)
    accepted=[]
    for e in graph.data["routes"]:
        if not e["open"] or e["review"]: continue
        info=graph.evaluate(e)
        mode="배" if e["kind"]=="해상항로" else "도보"
        if info["reason"] or info["modes"] is not None and mode not in info["modes"]: continue
        name=graph.data["routeTypes"][e["kind"]]["name"]+" · "+mode
        effort=fatigue.points(dict(type="transport",name=name,id="nav:"+e["id"]+":mode"),math.ceil(info["seconds"]))
        a,b=e["a"],e["b"]
        roads[a].add(e["kind"])
        roads[b].add(e["kind"])
        reverse[b].append((a,effort))
        if e["both"]: reverse[a].append((b,effort))
        accepted.append((e,effort))
    return graph,roads,reverse,accepted


def nearest(reverse, sources, effort=False):
    costs={i:0 for i in sources}
    queue=[(0,i) for i in costs]
    heapq.heapify(queue)
    while queue:
        d,i=heapq.heappop(queue)
        if d!=costs[i]: continue
        for j,f in reverse[i]:
            alt=d+(f if effort else 1)
            if alt<costs.get(j,math.inf):
                costs[j]=alt
                heapq.heappush(queue,(alt,j))
    return costs


def table(title,header,rows):
    def line(values,tag):
        return "<tr>"+"".join(f"<{tag}>{escape(str(v))}</{tag}>" for v in values)+"</tr>"
    return f"<h2>{title}</h2><div><table>"+line(header,"th")+"".join(line(r,"td") for r in rows)+"</table></div>"


def build(content):
    rows=content["rows"]
    idx={r["id"]:r for r in rows}
    graph,roads,reverse,edges=network(content)
    hubs=graph.hubs
    require(len(hubs)==840,"거점 수 변경: 검토 필요")
    catalog={k:read(k+"s",[]) for k in ("character","monster","dungeon")}
    ds={d["id"]:d for d in catalog["dungeon"]}
    beds={r["name"]:r["id"] for r in rows if r["type"]=="lodging"}
    local=defaultdict(list)
    for r in rows:
        if "hub" in r: local[r["hub"]].append(r)
    new=[]
    groups=defaultdict(list)
    sites={}
    details=[]
    empty=[]
    conflicts=[]
    missing=[]
    pending=Counter()
    capitals=[]
    for i,h in hubs.items():
        nation=idx[h["region"]]["name"]
        district=idx.get(h.get("district"),{})
        zone=district.get("name","")+" "+district.get("description","")
        k=size(h)
        if k=="수도": capitals.append(nation+" / "+h["name"])
        groups[nation].append(i)
        groups[k].append(i)
        wanted,rooms,work,reason=policy(h,nation,zone,roads[i])
        items=local[i]
        added=[]
        def ensure(t,**fields):
            if any(r["type"]==t and all(r.get(a)==b for a,b in fields.items()) for r in items): return
            name=LABEL.get(t,{"mental":"연구 보조","physical":"생산 보조"}.get(t))
            key="auto:"+i+":"+t+":"+":".join(fields.values())
            record=dict(type=t,hub=i,id=key,name=name,**TEMPLATES.get(t,{}),**fields)
            new.append(record)
            items.append(record)
            added.append(bed if t==L else ds[fields["dungeon"]]["name"] if t==D else name)
        types={r["type"] for r in items}
        for t in LABEL:
            if t in wanted and t not in (L,D): ensure(t)
        for bed in rooms: ensure(L,lodging=beds[bed])
        if work and not types.intersection(("mental","physical")): ensure(work)
        for d in DUNGEONS.get(h["name"],[]):
            if d in ds and ds[d].get("region")==h["region"] and ds[d]["active"]: ensure(D,dungeon=d)
        present={r["type"] for r in items if r["type"] in LABEL and
                 (r["type"]!=L or r["lodging"] not in content["basicRest"].values())}
        sites[i]=present
        key=[nation,k,h["name"],i]
        required,optional=RULES[k]
        for t in required-present: missing.append(key+[LABEL[t]])
        for t in sorted(present-required-optional):
            require(any(r["type"]==t and r["id"] in idx for r in items),"신규 제한 위반")
            conflicts.append(key+[LABEL[t],"기존 배치 보존"])
        if k=="소규모 거점" and len(present)>3: conflicts.append(key+["3종 초과","기존 배치 보존"])
        if not present: empty.append(key+[reason])
        incomplete=[]
        for t in (S,M,C,F):
            children={S:["shop"],M:["market"],C:["club"],F:["physical","mental"]}[t]
            if t in present and not any(r["type"] in children and r.get("enabled",True) for r in items):
                incomplete.append(LABEL[t])
        pending.update(incomplete)
        details.append(key+[" · ".join(LABEL[t] for t in LABEL if t in present),", ".join(added),", ".join(incomplete),h.get("traits","")])
    require(not missing,"필수 누락")
    state=read("region-progress",dict(hub=None,members={},bag={},rep={}))
    validate(rows+new,state,catalog)
    require(not (store.root/"users"/"trade.pending").exists(),"거래 정산 확인 필요")
    UserStore(store).check_regions(rows+new)
    totals=Counter(t for s in sites.values() for t in s)
    counts=Counter(r["type"] for r in new)
    caps="; ".join(capitals)
    print("수도",caps)
    print("신규",len(new),counts,"총계",totals,"미배치",len(empty),"충돌",len(conflicts),"미설정",pending)
    html="""<!doctype html><meta charset=utf-8><title>거점 설비 배치 감사</title>
    <style>body{font:15px system-ui;color:#21374a;margin:2em}div{overflow:auto;max-height:55vh}
    table{white-space:nowrap;border-spacing:0}th,td{padding:6px;border-bottom:1px solid #ddd}
    th{position:sticky;top:0;background:#29455a;color:white}tr:nth-child(even){background:#eef5f8}</style>"""
    html+=f"<h1>거점 설비 · 버전 {content['version']+bool(new)} 기준</h1>840곳 · 추가 {len(new)}행 · 기존 원문 행 {len(rows)}개 유지 · 필수 누락 {len(missing)} · 미배치 {len(empty)}<p>{escape(caps)}</p>"
    html+="설비는 종류 기준, 여러 숙소·던전은 한 종류로 계산. 기본 휴식·빈 숙소 틀 제외. 상품·고용·일감 미등록은 하단 상세 참조. 영지 1,000 G는 검토용 공통 분양가."
    html+=table("밀도",["설비","거점","비율","추가 행","검토 범위"],[[LABEL[t],totals[t],f"{totals[t]/8.4:.1f}%",counts[t],target] for t,target in zip(LABEL,["65–75","50–60","50–65","20–30","20–30","15–20","15–20","5–8","4–7","2–4","수도","등록분","도시·성"])])
    summary=[]
    for group,ids in groups.items():
        c=Counter(t for i in ids for t in sites[i])
        summary.append([group,len(ids),round(sum(c.values())/len(ids),2),*[c[t] for t in LABEL]])
    print([s[:3] for s in summary if s[0] in RULES])
    html+=table("국가 및 규모",["구분","거점","평균",*LABEL.values()],summary)
    head=["국가","규모","거점","ID"]
    html+=table("기존 예외",head+["설비","조치"],conflicts)+table("미배치",head+["사유"],empty)
    html+=table("원본 및 추가 배치",["항목","원본 행","추가 행"],[[t,sum(r["type"]==t for r in rows),counts[t]] for t in [*LABEL,"innSite","physical","mental"]])
    linked={r["dungeon"] for r in rows+new if r["type"]==D}
    html+="<p>위치 미확정 · 연결 보류: "+escape(", ".join(d["name"] for d in ds.values() if d["id"] not in linked))+"</p>"
    html+="<p>미설정: "+escape(str(dict(pending)))+"</p>"
    html+=table("거점별 상세 · 브라우저 찾기로 검색",head+["배치","이번 추가","세부 미설정","특징"],details)
    distances={t:nearest(reverse,[i for i in hubs if t in sites[i]]) for t in (L,S,M)}
    effort=nearest(reverse,[i for i in hubs if L in sites[i]],True)
    gaps=[]
    islands=defaultdict(list)
    for i,h in hubs.items():
        if size(h)=="탐험지역" or i in graph.data.get("intentional",[]): continue
        if h["layer"]=="지상": islands[graph.continent(i)].append(i)
        terrain=idx[h["region"]]["name"]
        if terrain=="봉인의 섬" and not sites[i]: continue
        important=roads[i]&{"국가 간선도로","산길","해상항로","국경 통로"} or terrain in ("북방한계령 이북","퓐프크로넨 산맥") or re.search("사막|교역|무역",h["traits"])
        hops=[distances[t].get(i,math.inf) for t in (L,S,M)]
        if (important and max(hops[:2])>2) or (size(h)!="야영지" and hops[2]>3) or effort.get(i,0)>=fatigue.MAX:
            gaps.append([terrain,h["name"],i,*hops,effort.get(i,"—"),", ".join(sorted(roads[i]))])
    print("도로",len(edges),"보급 검토",len(gaps),"최대 구간 피로",max(f for e,f in edges),"육지",len(islands))
    html+=f"<h2>보급 검토 {len(gaps)}곳</h2>개방·확정 및 지형 검증 통과 {len(edges)}개 경로, 방향 반영. 통행 자격·비용 충족 가정. 주요 도로·교역·산악·사막 숙박 또는 소모품점 2구간 초과, 거주지 시장 3구간 초과, 숙박까지 피로 {fatigue.MAX} 이상. inf는 도달 불가. 상품 미등록은 실제 구매 불가. 이동망 합성 수단명과 피로도 설정명이 다르면 0으로 계산됨."
    html+=table("검토 지점",["지역","출발","ID","숙소","소모품","시장","최소 피로","연결 유형"],gaps)
    html+=table("육지별 보급 · 이동 격자",["육지","대표 거점","거점 수","숙소","소모품점"],[[a,hubs[v[0]]["name"],len(v),sum(L in sites[i] for i in v),sum(S in sites[i] for i in v)] for a,v in islands.items()])
    html+=table("피로도 순 · 주요 구간",["출발","도착","경로 ID","유형","피로","출발 숙소/상점","도착 숙소/상점"],[[hubs[e["a"]]["name"],hubs[e["b"]]["name"],e["id"],e["kind"],f,*["/".join("O" if t in sites[e[j]] else "-" for t in (L,S)) for j in ("a","b")]] for e,f in sorted(edges,key=lambda p:-p[1]) if e["kind"] in ("산길","국가 간선도로","해상항로") or f>=fatigue.MAX])
    return new,html


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--apply",action="store_true")
    apply=parser.parse_args().apply
    src=store.root/"regions.json"
    before=src.read_bytes()
    content=read("regions",{})
    new,html=build(content)
    if apply and new:
        backup=ROOT/"backups"/f"regions-v{content['version']}.json"
        backup.parent.mkdir(exist_ok=True)
        if not backup.exists(): backup.write_bytes(before)
        require(backup.read_bytes()==before==src.read_bytes(),"원본 변경")
        content["rows"].extend(new)
        content["version"]+=1
        store.save("regions",content)
        require(read("regions",{})==content,"저장 검증 실패")
    report=ROOT/"docs"/("facility-audit.html" if apply else "facility-preview.html")
    report.write_text(html,"utf8")
