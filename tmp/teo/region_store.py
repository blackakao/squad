"""Single-player region commands. All durations in seconds, timestamps in ms."""
import json
import random
import threading
import tempfile
from pathlib import Path
import time
import uuid

# field: label, type or foreign key. Shared by validator and editor.
FIELDS = {
    "landmass": ("대륙권", "description:배치·지형:text"),
    "region": ("국가·세력/지역", "landmass:대륙권:landmass classification:분류:text recommendedCircle:권장서클:circle description:설명:text"),
    "district": ("권역", "region:지역:region description:설명:text"),
    "hub": ("거점", "region:지역:region district:권역:district layer:층:layer kind:구분:text traits:특징:text x:X:coordinate y:Y:coordinate description:설명:text"),
    "tier": ("평판 단계", "region:지역:region threshold:최소평판:int benefits:혜택계획:text"),
    "transport": ("교통수단", "factor:시간배율:factor cost:비용:int conditions:조건계획:text"),
    "route": ("이동 경로", "hub:출발:hub destination:도착:hub seconds:기본초:duration transports:교통수단:transport[] enabled:이용가능:bool"),
    "goodsCategory": ("상위 카테고리", "description:설명:text"),
    "goods": ("토산물", "category:상위카테고리:goodsCategory circle:서클:circle description:설명:text"),
    "localGoods": ("거점 토산물", "hub:거점:hub goods:토산물:goods"),
    "office": ("관공서", "hub:거점:hub bill:납세고지번호:text tax:세액(G):int benefits:길드복지:text passKey:이동권조건키:text passCost:이동권가격(G):int secretary:비서명:text salary:비서고용비(G):int"),
    "commission": ("군사 의뢰", "hub:거점:hub seconds:소요시간(초):duration gold:보상(G):int xp:인당경험치:int"),
    "delivery": ("군수물자 납품", "hub:거점:hub goods:납품물자:goods quantity:납품수량:int gold:보상(G):int"),
    "training": ("훈련소", "hub:거점:hub seconds:소요시간(초):duration cost:인당훈련비(G):int xp:인당경험치:int instructor:교관명:text premium:인당교관비(G):int bonus:인당추가경험치:int"),
    "bank": ("은행", "hub:거점:hub"),
    "estate": ("길드영지", "hub:거점:hub price:분양가(G):int seconds:휴식시간(초):duration fatigue:피로도회복(%):percent"),
    "physical": ("육체노동", "hub:거점:hub seconds:소요시간(초):duration step:추가작업당능력치:int wage:작업당품삯(G):int"),
    "mental": ("정신노동", "hub:거점:hub seconds:소요시간(초):duration step:추가작업당능력치:int wage:작업당품삯(G):int"),
    "factory": ("공장(공방)", "hub:거점:hub"),
    "innSite": ("숙소", "hub:거점:hub"),
    "gearShop": ("장비상점", "hub:거점:hub"),
    "shopSite": ("소모품점", "hub:거점:hub"),
    "clubSite": ("용병클럽", "hub:거점:hub"),
    "marketSite": ("토산물 상점", "hub:거점:hub"),
    "supply": ("소모품", "description:설명:text"),
    "lodging": ("숙소", "grade:등급:str cost:총비용(G):int seconds:소요시간(초):duration fatigue:피로도회복(%):percent notes:비고:text"),
    "dungeonLink": ("던전 배치", "hub:거점:hub dungeon:던전:dungeon"),
    "lodgingLink": ("숙소 배치", "hub:거점:hub lodging:숙소:lodging"),
    "shop": ("소모품점", "hub:거점:hub supply:상품:supply cost:판매가:int enabled:구매가능:bool"),
    "auction": ("경매장", "hub:거점:hub"),
    "arena": ("투기장", "hub:거점:hub"),
    "quest": ("퀘스트", "hub:거점:hub objective:종류:str goal:목적:str target:대상:text amount:배달수량:int seconds:소요초:int gold:보상금:int xp:인당경험치:int rep:지역평판:int previous:선행퀘스트:text"),
    "club": ("용병클럽", "hub:거점:hub character:캐릭터:character growth:성장정보:text cost:비용:int minimum:필요평판:int"),
    "market": ("토산물 상점", "hub:거점:hub goods:상품:goods cost:상점판매가:int bid:상점매입가:int"),
    "gather": ("채집", "hub:거점:hub method:채집유형:str goods:자원:goods seconds:초:duration quantity:수량:duration chance:성공률%:percent required:최소인원:duration"),
    "hunt": ("사냥", "hub:거점:hub monsters:몬스터:monster[] level:권장수준:int xp:인당경험치:int gold:재화:int goods:자원:goods quantity:수량:duration"),
    "patrol": ("치안활동", "hub:거점:hub difficulty:난도:str seconds:초:duration gold:재화:int rep:평판:int xp:인당경험치:int"),
}
FIELDS["inn"] = ("숙소", "hub:거점:hub " + FIELDS["lodging"][1])
SCHEMA = {k: [label, [f.split(":") for f in spec.split()]] for k, (label, spec) in FIELDS.items()}


def require(ok, message="입력값 또는 참조를 확인하세요."):
    if not ok:
        raise ValueError(message)


def normalized(value):
    return type(value) in (int, float) and 0 <= value <= 1


def check_storage(rows, state):
    index = {r["id"]: r for r in rows}
    for key, vault in state.get("vaults", {}).items():
        facility = index.get(key)
        require(facility and facility["hub"] == vault["hub"] and
                facility["type"] == ("estate" if vault.get("address") else "bank"),
                "분양한 영지 또는 보관 중인 금고는 해제하거나 이전할 수 없습니다.")
        require(all(index.get(k, {}).get("type") in ("goods", "supply") for k in vault["bag"]),
                "금고에 보관된 물품입니다.")


def transfer_storage(s, row, cmd, owned_items):
    key = row["id"]
    vaults = s.setdefault("vaults", {})
    vault = vaults.get(key)
    if cmd["op"] == "purchaseEstate":
        require(row["type"] == "estate" and not vault, "이미 분양받은 영지입니다.")
        require(s["gold"] >= row["price"], "재화 부족")
        s["gold"] -= row["price"]
        vaults[key] = dict(hub=s["hub"], address=uuid.uuid4().hex, gold=0, bag={}, items={})
        return
    require(row["type"] == "bank" or vault, "먼저 영지를 구입하세요.")
    if not vault:
        vault = dict(hub=s["hub"], gold=0, bag={}, items={})
    amount = cmd["amount"]
    require(type(amount) is int and amount > 0, "수량은 양의 정수로 입력하세요.")
    asset = cmd["asset"]
    require(asset in ("gold", "bag", "items"))
    if asset == "gold":
        carried, stored, item = s, vault, "gold"
    else:
        carried = s["bag"] if asset == "bag" else owned_items
        require(carried is not None, "보유 장비를 확인하세요.")
        stored, item = vault[asset], cmd["item"]
    source, target = (carried, stored) if cmd["op"] == "deposit" else (stored, carried)
    require(source.get(item, 0) >= amount, "금화 또는 물품 수량이 부족합니다.")
    source[item] -= amount
    if not source[item] and asset != "gold":
        del source[item]
    target[item] = target.get(item, 0) + amount
    if vault.get("address") or vault["gold"] or vault["bag"] or vault["items"]:
        vaults[key] = vault
    else:
        vaults.pop(key, None)


def available_quests(rows, state):
    done = set(state.get("completedQuests", []))
    running = {j["row"]["id"] for j in state["jobs"] if not j["claimed"] and j["row"]["type"] == "quest"}
    blocked = done | running
    return [r["id"] for r in rows if r["type"] == "quest" and r["hub"] == state["hub"]
            and r["id"] not in blocked and (not r["previous"] or r["previous"] in done)
            and (r["objective"] != "배달" or state["bag"].get(r["target"], 0) >= r["amount"])]


def is_capital(hub):
    kind = hub.get("kind", "")
    return ("수도" in kind or "중심도시" in kind or hub.get("name") == "한성"
            or (kind == "대도시" and hub.get("traits") in
                ("수도", "쥬신 수도", "공동수도", "지하 수도", "수도 및 대성당")))


def validate(rows, state, catalogs):
    quests = {r["id"]: r for r in rows if r["type"] == "quest"}
    check_storage(rows, state)
    districts = {r["id"]: r["region"] for r in rows if r["type"] == "district"}
    hubs = {r["id"]: r for r in rows if r["type"] == "hub"}
    factories = {r["hub"] for r in rows if r["type"] == "factory"}
    offices = {r["hub"] for r in rows if r["type"] == "office"}
    refs = {k: set() for k in SCHEMA}
    ids = set()
    placed = set()
    for row in rows:
        if row["type"] == "dungeonLink":
            pair = (row["hub"], "dungeon", row["dungeon"])
            require(pair not in placed, "이미 이 거점에 배치한 던전입니다.")
            placed.add(pair)
        if row["type"] == "lodgingLink":
            pair = (row["hub"], "lodging", row["lodging"])
            require(pair not in placed, "이 거점에 이미 배치한 숙소입니다.")
            placed.add(pair)
        if row["type"] in ("office", "factory"):
            hub = hubs.get(row["hub"], {})
            kind = hub.get("kind", "")
            capital = is_capital(hub)
            require(capital or (row["type"] == "factory" and "대도시" in kind),
                    "관공서는 수도급, 공장은 대도시급 이상에서 배치할 수 있습니다.")
        if row["type"] in ("physical", "mental"):
            require(row["hub"] in factories, "작업을 등록하려면 공장(공방)이 필요합니다.")
            require(row["step"] > 0 and row["wage"] > 0, "작업 기준과 품삯은 1 이상이어야 합니다.")
        if row["type"] == "estate":
            require(row["price"] > 0 and row["fatigue"] > 0, "분양가와 회복량을 확인하세요.")
        if row["type"] in ("commission", "delivery"):
            require(row["hub"] in offices, "군사 의뢰와 납품 항목은 관공서가 필요합니다.")
        if row["type"] == "delivery":
            require(row["quantity"] > 0, "납품 수량은 1 이상이어야 합니다.")
        if row["type"] == "training":
            require(row["cost"] > 0 and row["xp"] > 0, "훈련비와 경험치는 1 이상이어야 합니다.")
            require(not row["instructor"].strip() or row["bonus"] > 0, "교관 추가 경험치를 입력하세요.")
        if row["type"] in ("arena", "bank", "estate", "office", "factory", "training", "innSite", "shopSite", "gearShop", "clubSite", "marketSite", "auction"):
            site = (row["hub"], row["type"])
            require(site not in placed, "이미 배치된 설비입니다.")
            placed.add(site)
        allowed = {"id", "name", "type"} | {f[0] for f in SCHEMA[row["type"]][1]}
        if row["type"] == "region":
            allowed -= {"landmass", "classification", "recommendedCircle"} - row.keys()
        if row["type"] == "hub":
            allowed -= {"district", "layer", "kind", "traits", "x", "y"} - row.keys()
            if "district" in row:
                require(districts.get(row["district"]) == row["region"], "권역과 지역이 일치하지 않습니다.")
            require((row.get("x") is None) == (row.get("y") is None), "좌표는 X와 Y를 함께 입력하세요.")
        if row["type"] == "hunt" and "goods" not in row:
            allowed -= {"goods", "quantity"}
        if row["type"] == "gather" and "method" not in row:
            allowed.remove("method")
        if row["type"] == "patrol" and "xp" not in row:
            allowed.remove("xp")
        if row["type"] in ("inn", "club", "market", "shop") and "site" in row:
            allowed.add("site")
            require(row["site"])
        if row["type"] == "goods" and "circle" not in row:
            allowed.remove("circle")
        if row["type"] == "goods" and "category" not in row:
            allowed.remove("category")  # Existing uncategorized goods keep their IDs.
        require(set(row) == allowed, "정의되지 않은 필드 또는 누락된 필드입니다.")
        key = row["id"]
        require(isinstance(key, str) and key and key not in ids and row["name"].strip())
        ids.add(key)
        refs[row["type"]].add(key)
    refs["dungeon"] = {d["id"] for d in catalogs.get("dungeon", [])}
    for dungeon in catalogs.get("dungeon", []):
        require(all(item["id"] in refs["goods"] for item in dungeon.get("rewards", {}).get("goods", [])),
                "던전 보상에서 사용하는 토산물입니다.")
        require(not dungeon.get("region") or dungeon["region"] in refs["region"], "던전 소속 지역입니다.")
    for kind, field in (("character", "name"), ("monster", "label")):
        names = [c[field] for c in catalogs[kind]]
        refs[kind] = {n for n in names if names.count(n) == 1}
    for row in rows:
        for field, label, kind in SCHEMA[row["type"]][1]:
            if field not in row:  # Only legacy fields permitted by the key check above.
                continue
            v = row[field]
            if kind in ("int", "duration", "percent", "factor"):
                low = {"duration": 1, "factor": 0.001}.get(kind, 0)
                high = {"percent": 100, "factor": 1000, "duration": 31536000}.get(kind, 10**9)
                valid = type(v) is int or (kind == "factor" and type(v) is float)
                require(valid and low <= v <= high, label + " 범위 오류")
            elif kind == "circle":
                require(v is None or type(v) is int and 1 <= v <= 5, "권장 서클은 1~5입니다.")
            elif kind == "coordinate":
                require(v is None or normalized(v), "지도 좌표는 0~1 사이입니다.")
            elif kind == "layer":
                require(v in ("지상", "지하", "탐험"))
            elif kind == "bool":
                require(type(v) is bool)
            elif kind in ("str", "text"):
                require(isinstance(v, str) and (kind == "text" or v.strip()))
            else:
                values = v if kind.endswith("[]") else [v]
                require(isinstance(values, list) and values and all(x in refs[kind.removesuffix("[]")] for x in values),
                        row["name"] + ": " + label + " 참조 중 또는 이름 중복")
        if row["type"] == "quest":
            objective = row["objective"]
            require(objective in ("토벌", "배달", "연구"), "퀘스트 종류를 확인하세요.")
            require(row["gold"] or row["xp"] or row["rep"], "보상을 하나 이상 입력하세요.")
            require(row["seconds"] == 0 if objective == "토벌" else 1 <= row["seconds"] <= 31536000,
                    "배달·연구는 1초 이상, 토벌은 자동전투로 진행합니다.")
            require(row["amount"] > 0 if objective == "배달" else row["amount"] == 0, "배달 수량을 확인하세요.")
            targets = {"토벌": refs["monster"], "배달": refs["goods"], "연구": {""}}
            require(row["target"] in targets[objective], "퀘스트 대상을 확인하세요.")
            seen = {row["id"]}
            previous = row["previous"]
            while previous:
                require(previous in quests and previous not in seen, "선행 퀘스트가 없거나 순환합니다.")
                seen.add(previous)
                previous = quests[previous]["previous"]
        if row["type"] == "route":
            require(row["hub"] != row["destination"])
        if row["type"] in ("inn", "club", "market", "shop"):
            # Legacy offers without a site remain valid; linked offers protect their site.
            if row.get("site"):
                require(any(r["id"] == row["site"] and r["type"] == row["type"]+"Site"
                            and r["hub"] == row["hub"] for r in rows), "설비에 등록된 항목을 먼저 삭제하세요.")
        if row["type"] == "hunt":
            require(len(row["monsters"]) <= 10)
        if row["type"] == "gather":
            require(row["required"] <= 10)
    require(set(state["members"]) <= refs["character"], "고용 중인 캐릭터입니다.")
    require(set(state.get("civic", {})) <= refs["region"], "국가 등록 기록이 있습니다.")
    require(set(state["rep"]) <= refs["region"], "평판 기록이 있습니다.")
    require(set(state["bag"]) <= refs["goods"] | refs["supply"], "보유 중인 상품입니다.")
    if state["hub"]:
        require(state["hub"] in refs["hub"], "현재 거점입니다.")


import fatigue


def gather_success(job):
    # The random job ID fixes one draw across previews and normal settlement.
    return random.Random(job["id"]).randrange(100) < job["row"]["chance"]


def cancellation_quote(state, job_id, now):
    job = next((j for j in state["jobs"] if j["id"] == job_id), None)
    require(job and not job["claimed"] and job["row"]["hub"] == state["hub"]
            and not state["travel"], "현재 거점에서 진행 중인 활동이 아닙니다.")
    row = job["row"]
    kind = row["type"]
    require(job["start"] <= now < job["end"], "이미 완료된 활동입니다. 보상을 수령하세요.")
    steps = (now - job["start"]) * 5 // (job["end"] - job["start"])
    rewards = {}
    if kind in ("inn", "estate"):
        recovery = row["fatigue"] * steps // 5
        rewards["fatigue"] = {n: -min(recovery, state["members"][n]["fatigue"]) for n in job["party"]}
    elif kind == "gather":
        rewards["quantity"] = row["quantity"] * steps // 5 if gather_success(job) else 0
    else:
        require(kind in ("physical", "mental", "training", "commission", "patrol", "quest"),
                "시간제 활동만 중도 취소할 수 있습니다.")
        for field in ("gold", "xp", "rep"):
            if field in row:
                rewards[field] = row[field] * steps // 5
    if kind not in fatigue.REST:
        effort = job.get("effort", fatigue.points(row))
        elapsed = (now-job["start"])//1000
        delta = fatigue.points(row, elapsed) if elapsed and fatigue.rule(row)[1] else effort*steps//5
        rewards["fatigue"] = {n:min(delta, fatigue.MAX-state["members"][n]["fatigue"]) for n in job["party"]}
    return dict(id=job_id, percent=steps*20, rewards=rewards)


def apply_action(s, rows, cmd, now, characters=(), owned_items=None, basic_rest=None, legacy_xp=True):
    op = cmd["op"]
    travel = s["travel"]
    if travel and now >= travel["end"]:
        s["arrivalFatigue"] = fatigue.apply(s["members"], s["members"], travel.get("fatigue", 0))
        s.update(hub=travel["destination"], travel=None)
    if op == "sync":
        return
    require(not s["travel"], "이동 중입니다.")
    index = {r["id"]: r for r in rows}
    jobs = s["jobs"]
    members = s["members"]
    if op in ("enter", "selectHub"):
        require((op == "selectHub" or not s["hub"]) and index[cmd["id"]]["type"] == "hub")
        s["hub"] = cmd["id"]
        return
    require(not cmd.get("team") and op not in ("deploy", "withdraw"), "팀 배정은 지원하지 않습니다.")
    busy = {n for j in jobs if not j["claimed"] for n in j["party"]}
    region = index[s["hub"]]["region"]
    rep = s["rep"].get(region, 0)
    if op == "adjust":
        delta = cmd["delta"]
        require(type(delta) is int and abs(delta) <= 10**9)
        s["rep"][region] = max(0, rep + delta)
        return

    def pay(amount):
        require(s["gold"] >= amount, "재화 부족")
        s["gold"] -= amount

    def give(key, amount):
        count = s["bag"].get(key, 0) + amount
        require(count >= 0, "수량 부족")
        if count:
            s["bag"][key] = count
        else:
            s["bag"].pop(key, None)

    if op == "stopJob":
        quote = cancellation_quote(s, cmd["id"], now)
        require(cmd.get("quote") == quote, "정산 구간이 변경됐습니다. 취소 금액을 다시 확인하세요.")
        job = next(j for j in jobs if j["id"] == cmd["id"])
        rewards = quote["rewards"]
        pay(-rewards.get("gold", 0))
        if rewards.get("quantity"):
            give(job["row"]["goods"], rewards["quantity"])
        if rewards.get("rep"):
            s["rep"][region] = rep + rewards["rep"]
        for name in job["party"]:
            if legacy_xp:
                members[name]["xp"] += rewards.get("xp", 0)
            members[name]["fatigue"] += rewards.get("fatigue", {}).get(name, 0)
        job["fatigue"] = rewards["fatigue"]
        job.update(claimed=True, result="중도 취소", cancellation=quote, end=now)
        return

    if op in ("claim", "resolve", "cancel"):
        job = next((j for j in jobs if j["id"] == cmd["id"]), None)
        require(job and not job["claimed"] and now >= job["end"], "미완료 또는 이미 처리된 활동")
        row = job["row"]
        region = index[row["hub"]]["region"]
        rep = s["rep"].get(region, 0)
        kind = row["type"]
        combat = kind == "hunt" or (kind == "quest" and row["objective"] == "토벌")
        require(combat == (op != "claim"))
        result = "완료"
        if combat:
            result = "중단" if op == "cancel" else cmd["result"]
            require(result in ("승리", "패배", "무승부", "중단"))
            if op == "resolve":
                for name in job["party"]:
                    m = members[name]
                    for field in ("hp", "mp"):
                        value = cmd["vitals"][name][field]
                        require(type(value) is int and 0 <= value <= 10000)
                        m[field] = value
                    if "st" in cmd["vitals"][name]:
                        st = cmd["vitals"][name]["st"]
                        require(type(st) is int and 0 <= st <= 10000)
                        m["st"] = st
                    if legacy_xp and result == "승리":
                        m["xp"] += row["xp"]
                if result == "승리":
                    pay(-row["gold"])
                    if row.get("goods"):
                        give(row["goods"], row["quantity"])
        elif kind in ("physical", "mental"):
            pay(-row["gold"])
            result = f'작업량 {row["units"]}'
        elif kind in ("training", "commission"):
            if legacy_xp:
                for name in job["party"]:
                    members[name]["xp"] += row["xp"]
            if kind == "commission":
                pay(-row["gold"])
        elif kind in ("patrol", "quest"):
            pay(-row["gold"])
            if legacy_xp:
                for name in job["party"]:
                    members[name]["xp"] += row.get("xp", 0)
            s["rep"][region] = rep + row["rep"]
        elif kind == "gather":
            if gather_success(job):
                give(row["goods"], row["quantity"])
                result = f'+{row["quantity"]}'
            else:
                result = "수집 실패"
        if kind == "quest" and result in ("완료", "승리"):
            s.setdefault("completedQuests", []).append(row["id"])
            if combat:
                s["rep"][region] = rep + row["rep"]
        job["fatigue"] = fatigue.apply(members, job["party"], 0 if op=="cancel" else job.get("effort", fatigue.points(row)))
        job.update(claimed=True, result=result, end=now if combat else job["end"])
        return

    row = index[cmd["id"]]
    basic_rest = basic_rest or {}
    lodging = row.get("lodging", row["id"])
    if row["type"] in ("lodging", "lodgingLink") and lodging in (basic_rest.get("street"), basic_rest.get("camp")):
        if lodging == basic_rest.get("camp"):
            require(s["bag"].get(basic_rest["tent"], 0) > 0, "야영텐트를 가방에 넣어 주세요.")
        row = dict(index[lodging], type="inn", hub=s["hub"])
    elif row["type"] == "lodgingLink":
        # Snapshot the current resource for the existing rest/claim workflow.
        row = dict(index[row["lodging"]], type="inn", id=row["id"], hub=row["hub"])
    kind = row["type"]
    require(row.get("hub") == s["hub"] and row.get("enabled", True))
    if op in ("deposit", "withdrawVault", "purchaseEstate"):
        require(kind in ("bank", "estate"))
        transfer_storage(s, row, cmd, owned_items)
        return
    active = [j for j in jobs if not j["claimed"]]
    civic = s.get("civic", {}).get(region, {})
    citizen = s.get("nation") == region
    registered = citizen or civic.get("mercenary")
    governed = any(r["type"] == "office" and index[r["hub"]]["region"] == region for r in rows)
    if governed and op == "start" and kind in ("patrol", "hunt", "gather", "commission"):
        require(registered, "수도 관공서에서 길드 또는 용병 등록을 먼저 하세요.")
    if governed and op == "sell" and kind == "market":
        require(civic.get("merchant"), "교역청에서 상인 활동을 등록하세요.")
    if op == "civic" and kind == "office":
        service = cmd["service"]
        if service == "join":
            require(not s.get("nation"), "이미 국가에 소속된 길드입니다.")
            s["nation"] = region
        elif service == "mercenary":
            require(not registered, "이미 국내 활동 자격이 있습니다.")
            civic["mercenary"] = True
        elif service == "merchant":
            require(not civic.get("merchant"), "이미 등록했습니다.")
            civic["merchant"] = True
        elif service == "tax":
            bill = row["bill"].strip()
            require(citizen and bill and bill not in civic.get("paid", []), "납부 가능한 고지가 없습니다.")
            pay(row["tax"])
            civic.setdefault("paid", []).append(bill)
        elif service == "subsidy":
            require(citizen and not civic.get("pending"), "소속 길드만 한 번 신청할 수 있습니다.")
            civic["pending"] = True
        elif service == "declare":
            item = cmd.get("item")
            require(owned_items and owned_items.get(item, 0) > 0, "보유 장비만 신고할 수 있습니다.")
            require(item not in civic.get("declared", []), "이미 신고한 장비입니다.")
            civic.setdefault("declared", []).append(item)
        elif service == "pass":
            key = row["passKey"].strip()
            require(key and key not in s.get("permits", []), "구매 가능한 이동권이 없습니다.")
            pay(row["passCost"])
            s.setdefault("permits", []).append(key)
        elif service == "secretary":
            require(citizen and row["secretary"].strip() and not civic.get("secretary"), "비서를 고용할 수 없습니다.")
            pay(row["salary"])
            civic["secretary"] = row["secretary"]
        else:
            raise ValueError("관공서 업무를 확인하세요.")
        s.setdefault("civic", {})[region] = civic
    elif op == "deliver" and kind == "delivery":
        require(registered, "길드 또는 용병 등록이 필요합니다.")
        give(row["goods"], -row["quantity"])
        pay(-row["gold"])
    elif op == "travel" and kind == "route":
        if governed and index[row["destination"]]["region"] != region:
            require(civic.get("merchant") or not any(index[k]["type"] == "goods" for k in s["bag"]),
                    "토산물 반출은 교역청 상인 등록이 필요합니다.")
        require(not active and cmd["via"] in row["transports"], "진행 중 활동을 먼저 정산하세요.")
        via = index[cmd["via"]]
        require(not any(map(fatigue.blocked, members.values())), "탈진한 구성원을 먼저 쉬게 하세요.")
        pay(via["cost"])
        s["travel"] = dict(fatigue=fatigue.points(via, row["seconds"]*via["factor"]), start=now, end=now+round(row["seconds"]*via["factor"]*1000),
                           destination=row["destination"], via=via["id"], route=row["id"], path=row.get("path", []))
    elif op == "buy" and kind in ("market", "shop"):
        pay(row["cost"])
        give(row.get("goods") or row["supply"], 1)
    elif op == "sell" and kind == "market":
        give(row["goods"], -1)
        pay(-row["bid"])
    elif op == "hire" and kind == "club":
        name = row["character"]
        require(name not in members and rep >= row["minimum"], "이미 고용했거나 평판이 부족합니다.")
        pay(row["cost"])
        members[name] = dict(hp=10000, mp=10000, fatigue=0, xp=0)
    elif op == "start" and kind in ("quest", "hunt", "inn", "patrol", "gather", "training", "commission", "physical", "mental", "estate"):
        party = cmd["party"]
        eligible = set(members)
        require(isinstance(party, list) and row.get("required", 1) <= len(party) <= 10
                and len(set(party)) == len(party) and set(party) <= eligible-busy, "배정 인원을 확인하세요.")
        require(kind in fatigue.REST or not any(fatigue.blocked(members[n]) for n in party), "탈진: 휴식이 필요합니다.")
        if kind == "quest":
            require(row["id"] in available_quests(rows, s), "현재 수행할 수 없는 퀘스트입니다.")
            if row["objective"] == "배달":
                give(row["target"], -row["amount"])
            elif row["objective"] == "토벌":
                row = dict(row, monsters=[row["target"]])
        if kind == "hunt" or (kind == "quest" and row["objective"] == "토벌"):
            require(all(members[n]["hp"] for n in party), "HP가 0인 구성원은 사냥할 수 없습니다.")
        if kind == "estate":
            require(row["id"] in s.get("vaults", {}), "먼저 영지를 구입하세요.")
            row = dict(row, cost=fatigue.ESTATE_COST)
        if kind in ("physical", "mental"):
            stats = ("str", "vit", "agi") if kind == "physical" else ("int", "wis", "focus")
            attributes = {c["name"]: c["attributes"] for c in characters if c["name"] in party}
            require(set(party) <= attributes.keys(), "작업자의 능력치를 확인하세요.")
            units = sum(1 + sum(attributes[n].get(k, 0)*fatigue.band(members[n])[1]//100 for k in stats) // row["step"] for n in party)
            row = dict(row, units=units, gold=units * row["wage"])
        if kind == "training":
            advanced = cmd.get("advanced") is True
            require(not advanced or row["instructor"].strip(), "교관이 없습니다.")
            cost = row["cost"] + (row["premium"] if advanced else 0)
            pay(cost * len(party))
            row = dict(row, normalXp=row["xp"], xp=row["xp"] + (row["bonus"] if advanced else 0),
                       name=row["name"] + (" · 고급훈련" if advanced else " · 일반훈련"))
        else:
            pay(row.get("cost", 0))
        if kind in ("physical","mental","training","gather") and cmd.get("hours"):
            hours = cmd["hours"]
            require(type(hours) is int and 1 <= hours <= 24)
            # One normal production cycle followed by XP-only practice.
            rate = fatigue.rule(row)[1]
            limit = hours*3600
            if rate:
                remaining = min(fatigue.MAX-members[n]["fatigue"] for n in party)
                limit = min(limit, (remaining*3600+rate-1)//rate)
            row = dict(row, seconds=max(row["seconds"], limit))
        s["jobs"] = [dict(id=uuid.uuid4().hex, row=row, effort=fatigue.points(row), party=party, start=now,
                          end=now+row.get("seconds", 0)*1000, claimed=False)] + active + [j for j in jobs if j["claimed"]][:9]
    else:
        raise ValueError("허용되지 않는 활동입니다.")


class RegionStore:
    def __init__(self, root):
        self.root = root
        self.lock = threading.RLock()

    def read(self, name, default):
        path = self.root / (name + ".json")
        value = json.loads(path.read_text(encoding="utf-8")) if path.exists() else default
        if name == "items":
            import growth
            return growth.equipment_catalog(value, growth.settings(self))
        return value

    def save(self, name, value):
        path = self.root / (name + ".json")
        body = json.dumps(value, ensure_ascii=False, indent=2)+"\n"
        with self.lock:
            stream = tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.root,
                                                 prefix=name+".", suffix=".tmp", delete=False)
            temp = Path(stream.name)
            try:
                with stream:
                    stream.write(body)
                # Retry only the atomic replace, never the activity or its rewards.
                for delay in (0.02, 0.05, 0.1, 0.2, 0.4, None):
                    try:
                        temp.replace(path)
                        return
                    except OSError as exc:
                        if delay is None or getattr(exc, "winerror", None) not in (5, 32, 33):
                            raise
                        time.sleep(delay)
            finally:
                temp.unlink(missing_ok=True)

    def execute(self, cmd, replacement=None, check_users=None):
        with self.lock:
            content = self.read("regions", {"version": 0, "rows": []})
            s = self.read("region-progress", dict(version=0, hub=None, gold=0, bag={}, members={}, rep={}, jobs=[], travel=None))
            # Retire only developer deployments, never hired mercenaries or their jobs.
            s.pop("deployments", None)
            s.pop("teamMembers", None)
            s["members"] = {n:m for n,m in s["members"].items() if not m.get("teamOnly")}
            s["jobs"] = [j for j in s["jobs"] if not j.get("team")]
            for member in s["members"].values():
                member.setdefault("fatigue", 100)
            fatigue.migrate(s)
            # Older definitions and in-progress stays used HP/MP percentages.
            for row in content["rows"] + [job["row"] for job in s["jobs"]]:
                if row["type"] in ("inn", "lodging") and "hp" in row:
                    row["fatigue"] = row.pop("hp")
                    row.pop("mp", None)
                    row.setdefault("notes", "")
            catalogs = {k: self.read(k+"s", []) for k in ("character", "monster")}
            catalogs["dungeon"] = self.read("dungeons", [])
            if replacement:
                catalogs.update(replacement)
                if content["rows"] or s["members"]:
                    validate(content["rows"], s, catalogs)
                return
            now = time.time_ns() // 1000000
            rows = content["rows"]
            if cmd["op"] != "sync":
                require(cmd["revision"] == [content["version"], s["version"]], "데이터가 변경되었습니다. 새로고침하세요.")
            if cmd["op"] == "previewStop":
                return cancellation_quote(s, cmd["id"], now)
            reservations = content.get("reservations", [])
            network = self.read("world-navigation", None)
            if network:
                from navigation import player_rows, route_directory
            if cmd["op"] == "mapPosition":
                point = next((r for r in rows + reservations if r["id"] == cmd["id"]
                              and (r.get("type") == "hub" or r.get("status") == "reserved")), None)
                require(point and normalized(cmd["x"]) and normalized(cmd["y"]), "거점과 지도 좌표를 확인하세요.")
                point.update(x=cmd["x"], y=cmd["y"])
                content["version"] += 1
                self.save("regions", content)
            elif cmd["op"] in ("save", "delete"):
                require(not s["travel"] and all(j["claimed"] for j in s["jobs"]), "이동·활동 정산 후 편집하세요.")
                key = cmd.get("id")
                if cmd["op"] == "delete":
                    navigation = self.read("world-navigation", {})
                    require(key not in navigation.get("ports", []) and
                            not any(key in (e["a"], e["b"]) for e in navigation.get("routes", [])),
                            "3D 지도에서 연결 경로와 항구 지정을 먼저 해제하세요.")
                    require(not any(key in (r["district"], r["region"]) for r in reservations),
                            "예약 거점이 연결되어 있습니다.")
                require(key or cmd["op"] == "save")
                if key:
                    old = next(r for r in rows if r["id"] == key)
                    rows.remove(old)
                if cmd["op"] == "save":
                    kind = cmd["row"]["type"]
                    if kind == "goods":
                        require(cmd["row"].get("category"), "상위 카테고리를 선택하세요.")
                    if kind == "goodsCategory":
                        name = cmd["row"]["name"].strip().casefold()
                        require(not any(r["type"] == kind and r["name"].strip().casefold() == name for r in rows),
                                "이미 등록된 카테고리입니다.")
                    require(not key or kind == old["type"])
                    record = dict(cmd["row"], id=key or uuid.uuid4().hex)
                    if key and kind == "hub" and "traits" in old:
                        record.setdefault("traits", old["traits"])
                    rows.append(record)
                basic = content.get("basicRest")
                if basic:
                    index = {r["id"]: r for r in rows}
                    require(all(k in index for k in basic.values()), "기본 휴식 자원은 삭제할 수 없습니다.")
                    street, camp = index[basic["street"]], index[basic["camp"]]
                    require(street["cost"] == 0 and 0 < street["fatigue"]*camp["seconds"] < camp["fatigue"]*street["seconds"],
                            "노숙은 무료이며 야영의 시간당 회복량이 더 커야 합니다.")
                validate(rows, s, catalogs)
                if check_users:
                    check_users(rows)
                content["version"] += 1
                self.save("regions", content)
            else:
                before = s["travel"]
                action_rows = rows
                if network and cmd["op"] == "travel" and cmd["id"].startswith("nav:"):
                    action_rows = player_rows(content, network, s)
                apply_action(s, action_rows, cmd, now, catalogs["character"], basic_rest=content.get("basicRest"))
                if cmd["op"] != "sync" or before != s["travel"]:
                    s["version"] += 1
                    self.save("region-progress", s)
            routes = route_directory(content, network) if network else []
            departures = []
            if network and s["hub"]:
                departures = [r for r in player_rows(content, network, s) if r["id"].startswith("nav:")]
            dungeons = [dict(id=d["id"], name=d["name"], active=d["active"], limit=d["limit"])
                        for d in catalogs["dungeon"]]
            return dict(rows=rows, dungeons=dungeons, basicRest=content.get("basicRest", {}), quests=available_quests(rows,s), routes=routes, departures=departures, reservations=reservations,
                        state=s, revision=[content["version"], s["version"]], now=now, schema=SCHEMA)
