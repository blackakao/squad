"""Ordered, additive placement policy. No nation, route or hub mutations."""
import re
from region_store import is_capital

LABEL = dict(zip("lodgingLink shopSite marketSite estate training clubSite bank factory arena auction office dungeonLink".split(),
                 "숙소 소모품점 토산물상점 길드영지 훈련소 용병클럽 은행 공장 투기장 경매장 관공서 던전".split()))
L,S,M,E,T,C,B,F,A,Q,O,D = LABEL
G = "gearShop"
LABEL[G] = "장비상점"
# Required, optional. Capital status is independent of the original kind.
RULES = {
    "수도": ({G,L,S,Q,A,C,M,O,T,B,E}, {F,D}),
    "대도시": ({G,L,S,C,M,B,E}, {Q,A,T,F,D}),
    "소도시": ({G,L,S,M}, {A,C,T,B,E,D}),
    "성": ({G,L,S,T}, {A,C,M,B,E,D}),
    "소규모 거점": (set(), {L,S,M,E,D}),
    "야영지": (set(), {L,S,M,D}),
    "탐험지역": (set(), {D}),
}
# Only unambiguous capital locations. Region IDs are checked against the catalog.
DUNGEONS = {"한성": ["dungeon_jushin_hanseong","dungeon_jushin_bamboo"]}
TEMPLATES = {
    E: dict(price=1000, seconds=240, fatigue=100),
    T: dict(seconds=60, cost=1, xp=100, instructor="", premium=0, bonus=0),
    O: dict(bill="", tax=0, benefits="", passKey="", passCost=0, secretary="", salary=0),
    "mental": dict(seconds=60, step=150, wage=100),
    "physical": dict(seconds=60, step=150, wage=100),
}
def size(h):
    return "수도" if is_capital(h) else h["kind"]

def policy(h, nation, district, roads):
    k=size(h)
    mandatory, optional=RULES[k]
    tags=" ".join([h.get("traits",""),h.get("description",""),district])
    def has(pattern):
        return bool(re.search(pattern,tags))
    religion=has("종교|순례|사원|수도원|성당|신전|성지") or nation in ("달빛교단","신성교단")
    rural=has("농|목축|어촌|어업|광산|채굴|채광|목장|곡물|벌목")
    resort=has("휴양|관광|온천|오락|축제|놀이|개척") or nation=="쀼랜드"
    port=has("항구|항만|물류|해운|운하|수운|보급항|선착장|나루|선박")
    trade=has("상업|시장|무역|교역|상단|도매|상인|거래|유통") or nation in ("중립지대","남부 대륙 공동수도권")
    military=has("군사|군단|국경|주둔|방위|수비|병참|해군|훈련|성기사|요새|방어|전초|장벽|기병|전선|대마법") or k=="성"
    if nation=="철의 요정":
        military=h["layer"]=="지상" and (military or "군사도로" in roads)
    research=has("연구|학술|연금|의약|과학|교육|학원|치료") or (nation=="돌연변이" and k=="수도")
    industry=has("공업|산업|제조|제작|생산|조선|제련|군수|금속|대장|가공|공방|제분") or (
        nation=="철의 요정" and h["layer"]=="지하" or nation=="소악마 군단" and (k=="수도" or has("마법")))
    crossroads=has("오아시스|교통|가도|관문|대상|여행|역참|숙박|통행|교역로|고개") or "국가 간선도로" in roads
    mountain=nation=="퓐프크로넨 산맥" and (trade or "산길" in roads or crossroads)
    outpost=has("탐험|탐사|개척|보급|지원기지|전진기지|상륙기지")
    if k=="탐험지역" or nation.startswith("누레아 죽음"):
        return set(), [], None, "탐험 전용"
    if k=="야영지" or nation=="봉인의 섬":
        permanent=has("상설|보급기지|상주|상설 탐험대")
        supply=permanent if nation=="봉인의 섬" else permanent or outpost or crossroads or mountain
        return ({S} if supply else set()), (["여관"] if permanent and has("숙소|숙박|여관") else []), None, ("보급기지" if supply else "비상설 야영지")
    planned=set(mandatory)
    if k=="소규모 거점":
        if resort:
            planned.update([E,L,M])
        elif mountain or (nation=="북방한계령 이북" and (trade or crossroads)):
            planned.update([L,S])
            if trade: planned.add(M)
        else:
            if trade or rural or port or industry or (research and has("연금|의약")) or nation in ("슈련","숲의 요정") and has("자원|채집|수산|약초|목재"): planned.add(M)
            if religion or military or port or crossroads or (outpost and not rural): planned.add(S)
            if rural or religion or crossroads or has("마을|주민|거주|취락|숙박|숙소") or (port and trade): planned.add(L)
            if not planned: planned.add(S if has("유적|경계|감시|위험|연구") else L)
    else:
        if trade or port or industry or resort: planned.add(M)
        if nation=="신성교단" and k=="소도시": planned.add(T)
        if military:
            planned.add(T)
            if has("주둔|용병|군단|국경|해군|병참|본부|기사|기병") or nation in ("뤼크 왕국","테오카틀 왕국","쥬신"): planned.add(C)
        if military and (has("훈련|기사|군단|본부|결투") or nation in ("뤼크 왕국","릴마리온")): planned.add(A)
        if port or has("무역|운하|상업|도매|금융") or nation in ("중립지대","남부 대륙 공동수도권"): planned.add(B)
        if nation=="중립지대": planned.add(C)
        if resort or trade and has("행정|길드|무역") or nation in ("중립지대","남부 대륙 공동수도권"): planned.add(E)
        if has("무역|상업|도매|황도") or nation in ("중립지대","남부 대륙 공동수도권"): planned.add(Q)
        if industry or research: planned.add(F)
    planned &= mandatory|optional
    beds=[]
    if L in planned:
        beds=["성" if k=="성" else "민가" if k=="소규모 거점" and rural and not (mountain or resort) else "여관"]
        if k=="수도": beds+=["길드연합","성"]
        elif k=="대도시" and (has("길드") or nation=="중립지대"): beds.append("길드연합")
        if religion:
            if k=="소규모 거점" and not (resort or mountain): beds=[]
            beds.append("종교시설")
    # Directed network audit: supply stops more than two legs away.
    if k=="소규모 거점":
        if h["id"] in {"SHU-005","SHU-010","NORTH-011","IMP-013","IMP-027"}:
            planned.add(S)
        if h["id"] in {"SHU-005","IMP-027"} and not beds:
            planned.add(L)
            beds=["민가"]
        if h["id"]=="IMP-013":
            planned.add(M)
    return planned,beds,("mental" if research else "physical") if F in planned else None,""
