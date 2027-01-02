"""Caller holds REGIONS.lock. Alpha outcomes come from the local battle engine."""
import random
import uuid
import time
from region_store import require


def validate(rows, monsters):
    ids = [m["id"] for m in monsters if m.get("id")]
    require(len(ids) == len(set(ids)), "몬스터 ID 중복")
    seen = set()
    for d in rows:
        require(isinstance(d["id"], str) and d["name"].strip() and type(d["active"]) is bool)
        require(type(d["limit"]) is int and d["limit"] in (1, 3, 5, 10))
        require(type(d["days"]) is int and 0 <= d["days"] <= 90000000)
        require(1 <= len(d["waves"]) <= 40)
        for i, w in enumerate(d["waves"], 1):
            require(isinstance(w["id"], str) and w["id"] and w["id"] not in seen)
            seen.add(w["id"])
            w.update(order=i, dungeonId=d["id"])
            for pack in w["packs"]:
                require(pack["id"] in ids, f'{d["name"]} {i}웨이브 몬스터 참조 확인')
                require(pack.get("formation") in (None,"front","middle","back"), "배치 위치를 확인하세요.")
                require(type(pack["count"]) is int and pack["count"] > 0)
            require(sum(p["count"] for p in w["packs"]) <= 10, "웨이브당 최대 10마리")


def validate_rewards(d, rows):
    rewards = d.get("rewards")
    if rewards is None:
        return
    require(isinstance(rewards, dict) and isinstance(rewards.get("goods"), list) and rewards["goods"])
    goods = {r["id"] for r in rows if r["type"] == "goods"}
    require(type(rewards.get("xp")) is int and rewards["xp"] > 0)
    for item in rewards["goods"]:
        require(isinstance(item, dict) and item.get("id") in goods, "던전 보상 소재를 확인하세요.")
        require(type(item["quantity"]) is int and item["quantity"] > 0
                and type(item["chance"]) is int and 0 < item["chance"] <= 100)
        require(isinstance(item.get("kinds"), list) and item["kinds"] and set(item["kinds"]) <= {"normal", "boss", "final_boss"})


def grant_clear(user, attempt, free, rows):
    definition = attempt["definition"]
    rewards = definition.get("rewards")
    if not rewards or definition.get("test") or "reward" in attempt:
        return
    validate_rewards(definition, rows)
    bosses = {m["id"] for m in attempt["monsters"] if m.get("rank") in ("boss", "final")}
    kinds = set()
    for wave in definition["waves"]:
        is_boss = any(p["id"] in bosses for p in wave["packs"])
        kinds.add("boss" if is_boss else "normal")
        if is_boss and wave["id"] == definition["waves"][-1]["id"]:
            kinds.add("final_boss")
    state = user["state"]
    received = {}
    for item in rewards["goods"]:
        if kinds.intersection(item["kinds"]) and random.randrange(100) < item["chance"]:
            key = item["id"]
            received[key] = received.get(key, 0) + item["quantity"]
            state["bag"][key] = state["bag"].get(key, 0) + item["quantity"]
    attempt["reward"] = dict(xp=rewards["xp"], goods=received)


def catalog_locations(game, rows):
    regions = game.read("regions", {}).get("rows", [])
    names = {r["id"]: r.get("name") for r in regions}
    hubs = {r["id"]: r for r in regions if r["type"] == "hub"}
    owners = {d["id"]: d.get("region") for d in rows}
    locations = {}

    def add(key, value):
        labels = locations.setdefault(key, [])
        if value not in labels:
            labels.append(value)

    for link in regions:
        if link["type"] == "dungeonLink":
            add(link["dungeon"], names.get(link["hub"]) or "거점 미확인")
    # Field sites have coordinates, not district IDs. Use their approach hubs.
    for site in game.read("world-navigation", {}).get("dungeonSites", []):
        key = site["dungeon"]
        for entry in site.get("entrances") or [site]:
            hub = hubs.get(entry.get("hub"), {})
            region = names.get(owners.get(key)) or names.get(hub.get("region"))
            district = names.get(hub.get("district"))
            add(key, " / ".join(filter(None, (region, district))) or "필드")
    return locations


def manage(game, cmd):
    rows = game.read("dungeons", [])
    if cmd["op"] == "catalog":
        return dict(rows=rows, locations=catalog_locations(game, rows))
    if cmd["op"] == "list":
        return rows
    d = cmd["definition"]
    old = next((r for r in rows if r["id"] == d["id"]), None)
    require(d["id"] and (old and old["updated"] == d["updated"] or not old and not d.get("updated")),
            "목록을 새로고침하세요.")
    if old:
        rows.remove(old)
    if cmd["op"] == "save":
        validate_rewards(d, game.read("regions", {}).get("rows", []))
        now = time.time_ns() // 1000000
        d.update(created=old["created"] if old else now, updated=now)
        rows.append(d)
    else:
        require(old and cmd["op"] == "delete")
        require(not any(s["dungeon"] == old["id"] for s in game.read("world-navigation", {}).get("dungeonSites", [])),
                "월드맵에서 던전 배치를 먼저 해제하세요.")
        require(not any(r["type"] == "dungeonLink" and r["dungeon"] == old["id"]
                        for r in game.read("regions", {}).get("rows", [])),
                "지역 관리에서 거점의 던전 배치를 먼저 해제하세요.")
    validate(rows, game.read("monsters", []))
    game.save("dungeons", rows)
    return rows


import fatigue


def available(user):
    state = user["state"]
    busy = {n for j in state["jobs"] if not j["claimed"] and not j.get("team") for n in j["party"]}
    return {v["instanceId"]: n for n, v in user["owned"].items()
            if not state["travel"] and n not in busy and state["members"][n]["hp"]
            and not fatigue.blocked(state["members"][n]) and not state["members"][n].get("teamOnly")}


def reset_at(d, now):
    return now + d["days"] * 86400000


def play(store, user, cmd, now):
    rows = {d["id"]: d for d in store.game.read("dungeons", []) if d["active"]}
    history = user.setdefault("dungeonRuns", [])
    latest = {a["dungeonId"]: a for a in history}
    free = available(user)
    action = cmd["action"]
    if action != "list":
        key = cmd["id"]
        a = latest.get(key)
        if action == "enter":
            require(not a or a["status"] in ("failed", "clear") and now >= a["nextAt"], "입장 불가")
            d = rows[key]
            validate_rewards(d, store.game.read("regions", {}).get("rows", []))
            party = cmd["party"]
            require(1 <= len(party) <= d["limit"] and len(set(party)) == len(party)
                    and set(party) <= free.keys(), "참가 인원 또는 활동 상태 확인")
            require(all(w["packs"] for w in d["waves"]), "빈 웨이브가 있습니다.")
            ids = {p["id"] for w in d["waves"] for p in w["packs"]}
            monsters = [m for m in store.game.read("monsters", []) if m.get("id") in ids]
            validate([d], monsters)
            a = dict(id=uuid.uuid4().hex, userId=user["id"], dungeonId=key, party=party,
                     definition=d, monsters=monsters, entered=now, clearedAt=None, nextAt=0,
                     current=1, cleared=[], results=[], status="ready", recovery="carry",
                     entryVitals={pid: {key: 10000 if d.get("test") else
                                        user["state"]["members"][free[pid]].get(key, 10000)
                                        for key in ("hp", "mp", "st")} for pid in party})
            if d.get("ally"):
                a.update(allyId=a["id"]+":"+d["ally"]["id"], flags=dict(d["story"]["flags_at_entry"]), storyEvents=[])
            history.append(a)
            latest[key] = a
        else:
            require(a and a["id"] == cmd["attempt"] and a["current"] == cmd["wave"], "이미 변경된 공략입니다.")
            if action == "next":
                require(a["status"] == "won")
                require(set(a["party"]) <= free.keys(), "탈진 또는 활동 중: 휴식·정산 후 재개하세요.")
                a.update(current=a["current"]+1, status="ready")
            else:
                require(action == "result" and a["status"] == "ready" and set(a["party"]) <= free.keys())
                outcome = cmd["result"]
                require(outcome in ("승리", "패배", "무승부"))
                packs = a["definition"]["waves"][a["current"]-1]["packs"]
                for side, count in (("allies", len(a["party"])+int("allyId" in a)), ("enemies", sum(p["count"] for p in packs))):
                    members = cmd[side]
                    require(isinstance(members, list) and len(members) == count)
                    for member in members:
                        require(isinstance(member, dict) and isinstance(member.get("name"), str))
                        detail = member.get("contribution")
                        if detail is not None:
                            require(isinstance(detail, dict) and isinstance(detail.get("groups"), list)
                                    and all(isinstance(detail.get(k), dict) for k in ("direct", "summon", "total"))
                                    and all(isinstance(group, dict) for group in detail["groups"]))
                if "allyId" in a:
                    require({m.get("instanceId") for m in cmd["allies"]} == {*a["party"], a["allyId"]})
                    if outcome == "승리":
                        for event in a["definition"]["story"]["events"]:
                            if event["wave_number"] != a["current"] or event["id"] in a["storyEvents"]:
                                continue
                            require(all(a["flags"].get(k)==v for k,v in event["requires_flags"].items()))
                            a["flags"].update(event["set_flags"])
                            a["storyEvents"].append(event["id"])
                events = cmd.get("events", [])
                require(isinstance(events, list) and len(events) <= 1000)
                seconds = cmd.get("durationSeconds", 0)
                require(type(seconds) in (int, float) and 0 <= seconds < float("inf"))
                a["results"].append(dict(durationSeconds=seconds, wave=a["current"], at=now, result=outcome,
                                         allies=cmd["allies"], enemies=cmd["enemies"], events=events))
                if not a["definition"].get("test"):
                    prior = a["results"][-2]["allies"] if len(a["results"]) > 1 else []
                    dead = {m["name"] for m in prior if m.get("alive") is False}
                    a["results"][-1]["fatigue"] = fatigue.apply(user["state"]["members"],
                        [free[i] for i in a["party"] if free[i] not in dead], fatigue.FIXED["dungeon"])
                a["status"] = "failed"
                if outcome == "승리":
                    a["cleared"].append(a["current"])
                    a["status"] = "won"
                    if len(a["cleared"]) == len(a["definition"]["waves"]):
                        grant_clear(user, a, free, store.game.read("regions", {}).get("rows", []))
                        a.update(status="clear", clearedAt=now, nextAt=reset_at(a["definition"], now))
                if not a["definition"].get("test"):
                    import growth
                    config = growth.settings(store.game)
                    fraction = 0
                    if outcome != "승리":
                        for enemy in cmd["enemies"]:
                            hp, maximum = enemy.get("hp", 1), enemy.get("maxHp", 1)
                            require(type(hp) in (float,int) and type(maximum) in (float,int) and maximum > 0)
                            fraction += 1 if enemy.get("alive") is False else 1-min(1,max(0,hp/maximum))
                        fraction /= len(cmd["enemies"])
                    a["progressXp"] = int(config["waveXp"]*(len(a["cleared"])+fraction))
                    if a["status"] in ("clear", "failed"):
                        a["clearXp"] = a.get("reward", {}).get("xp",0)*config["clearPercent"]//100
                        a["growth"] = growth.award(user, [free[i] for i in a["party"]],
                            a["progressXp"]+a["clearXp"], "dungeon", now, config, outcome != "승리",
                            recommended=growth.recommendation(store.game.read("regions",{})["rows"],
                                user["state"]["hub"],a["definition"].get("region")))
        store.save(user)
    for key, a in latest.items():
        if a["status"] in ("ready", "won"):
            rows.setdefault(key, a["definition"])
    return dict(waveFatigue=fatigue.FIXED["dungeon"], rows=list(rows.values()), runs=list(latest.values()), now=now, free=list(free),
                userId=user["id"], version=user["state"]["version"])
