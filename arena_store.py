"""Global asynchronous 1v1 arena. Like hunts, combat runs in the local client."""
import fatigue
import random
import uuid

from region_store import RegionStore, require


def standings(users, league):
    table = []
    for user in users:
        if user["status"] != "active":
            continue
        key = user["id"]
        stats = league["scores"].get(key, dict(rating=1000, wins=0, losses=0, draws=0))
        table.append(dict(id=key, name=user["name"], guild=user["guild"],
                          eligible=any(not fatigue.blocked(m) for m in user["state"]["members"].values()), **stats))
    return sorted(table, key=lambda r: (-r["rating"], -r["wins"], r["name"], r["id"]))


def storage(store):
    files = RegionStore(store.files.root / "arena")
    return files, files.read("league", dict(scores={}, pending={}, history=[]))


def board(store):
    _, league = storage(store)
    return dict(table=standings(store.users(), league), history=league["history"])


def fighter(store, user, name):
    require(name in user["state"]["members"], "보유 용병을 선택하세요.")
    member = user["state"]["members"][name]
    require(not fatigue.blocked(member), "탈진: 휴식이 필요합니다.")
    base = store.attach(user)[name]
    import growth, time
    growth.initialize(user, growth.settings(store.game), time.time_ns()//1000000)
    store.release_locked(user, {i["id"]:i for i in store.game.read("items", [])})
    own = user["owned"][name]
    sets = own["equipmentSets"]
    gear = sets[own["activeEquipmentSet"]]["equipment"] if sets else {}
    return {**base, "growth": own["growth"], "fatigueRate": fatigue.band(member)[1], "attributes": own["attributes"], "equipment": gear,
            "equipmentSets": [], "activeEquipmentSet": 0}


def play(store, user, rows, cmd, now):
    state = user["state"]
    require(not state["travel"] and any(r["type"] == "arena" and r["hub"] == state["hub"]
                                        for r in rows), "현재 거점의 투기장에서만 이용할 수 있습니다.")
    key = user["id"]
    action = cmd["action"]
    if action == "board":
        return board(store)
    files, league = storage(store)
    users = store.users()
    table = standings(users, league)
    scores = {r["id"]: r for r in table}
    me = scores[key]
    if action == "match":
        candidates = [r for r in table if r["id"] != key and r["eligible"]]
        require(candidates, "대전 가능한 다른 유저가 없습니다.")
        random.shuffle(candidates)
        rival = min(candidates, key=lambda r: abs(r["rating"]-me["rating"]))
        other = store.load(rival["id"])
        fighters = [fighter(store, user, cmd["member"]),
                    fighter(store, other, random.choice([n for n,m in other["state"]["members"].items() if not fatigue.blocked(m)]))]
        gear = {item for f in fighters for item in f["equipment"].values() if isinstance(item, str)}
        token = uuid.uuid4().hex
        league["pending"][key] = dict(token=token, rival=rival["id"], hub=state["hub"],
                                      expires=now+300000, names=[f["name"] for f in fighters])
        response = dict(token=token, rival=rival["name"], fighters=fighters,
                        items=[i for i in store.game.read("items", []) if i["id"] in gear])
    else:
        match = league["pending"].pop(key, None)
        require(action == "resolve" and match and match["token"] == cmd["token"]
                and match["hub"] == state["hub"] and now <= match["expires"]
                and match["rival"] in scores, "만료되었거나 이미 정산한 대전입니다.")
        rival = scores[match["rival"]]
        result = cmd["result"]
        require(result in ("승리", "패배", "무승부"))
        actual = {"승리": 1, "패배": 0, "무승부": .5}[result]
        expected = 1 / (1 + 10 ** ((rival["rating"]-me["rating"])/400))
        delta = round(32 * (actual-expected))
        me["rating"] += delta
        rival["rating"] -= delta
        me["draws" if actual == .5 else "wins" if actual else "losses"] += 1
        rival["draws" if actual == .5 else "losses" if actual else "wins"] += 1
        for row in (me, rival):
            league["scores"][row["id"]] = {k: row[k] for k in ("rating","wins","losses","draws")}
        entry = dict(at=now, challenger=me["name"], opponent=rival["name"],
                     fighters=match["names"], result=result, delta=delta)
        league["history"] = [entry, *league["history"][:19]]
        response = dict(table=standings(users, league), history=league["history"], entry=entry)
    files.root.mkdir(parents=True, exist_ok=True)
    files.save("league", league)
    return response
