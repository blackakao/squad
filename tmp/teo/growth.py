"""Growth lives on the recruit instance, not the account or class template."""
from region_store import require

DAY = 86400000
DEFAULT = dict(maxLevel=50, baseXp=100, increment=20, initialPoints=3, pointsPerLevel=3,
               resetDays=30, allowResetItem=False, battleKeep=30, dungeonKeep=50,
               failureCooldownMinutes=60, difficultyPercent=10, extraMemberPercent=0,
               hourly=dict(training=60, physical=48, mental=48, gather=42, patrol=120, commission=180),
               huntMultiplier=10, questBonus=100, waveXp=26, clearPercent=100,
               circles=[dict(level=10*i+1, days=i+1, percent=20*(i+1)) for i in range(5)],
               regionXpPercent=[100, 80, 60, 40, 20], questMembers={})


def settings(game):
    # Saves made before circles contain only the original growth keys.
    return {**DEFAULT, **game.read("growth", {})}


def equipment_catalog(items, config):
    # Only the original item_basic_ namespace participates in growth.
    roots = [dict(i, requiredCircle=i.get("requiredCircle", 5)) for i in items if not i.get("baseItemId")]
    result = roots.copy()
    for item in roots:
        tier = item["requiredCircle"]
        require(type(tier) is int and 1 <= tier <= 5, "장비 요구 서클은 1~5입니다.")
        if not item["id"].startswith("item_basic_"):
            continue
        require(tier == 5, "기본 장비 원본은 5서클입니다.")
        for circle, row in enumerate(config["circles"][:4], 1):
            def scaled(value):
                return value * row["percent"] // 100
            child = dict(item, id=f'{item["id"]}:c{circle}', requiredCircle=circle,
                         baseItemId=item["id"], name=f'{item["name"]} ({circle}서클)')
            for key in ("hp","mp","st","atk","magic","speed","defense","resistance"):
                if key in item:
                    child[key] = scaled(item[key])
            if item.get("statModifiers"):
                child["statModifiers"] = {k: scaled(v) for k,v in item["statModifiers"].items()}
            result.append(child)
    require(len({i["id"] for i in result}) == len(result), "장비 ID 중복")
    return result


def stage(c, level):
    return sum(level >= row["level"] for row in c["circles"])


def recommendation(rows, hub, region=None):
    if not region:
        region = next((r["region"] for r in rows if r["type"]=="hub" and r["id"]==hub), None)
    return next((r.get("recommendedCircle") for r in rows if r["type"]=="region" and r["id"]==region), None)


def region_rate(c, circle, recommended):
    return c["regionXpPercent"][circle-recommended] if recommended and circle>recommended else 100


def validate(c):
    require(isinstance(c, dict) and c.keys() == DEFAULT.keys())
    for k, v in DEFAULT.items():
        if type(v) is int:
            require(type(c[k]) is int and 0 <= c[k] <= 100000)
    require(1 <= c["maxLevel"] <= 100 and c["baseXp"] and c["resetDays"]
            and c["failureCooldownMinutes"] and max(c["battleKeep"], c["dungeonKeep"]) <= 100)
    require(type(c["allowResetItem"]) is bool and isinstance(c["hourly"], dict)
            and c["hourly"].keys() == DEFAULT["hourly"].keys()
            and all(type(x) is int and 0 <= x <= 100000 for x in c["hourly"].values()))
    stages = c["circles"]
    require(isinstance(stages,list) and len(stages)==5, "서클은 5개입니다.")
    last_level = last_rate = 0
    for row in stages:
        require(isinstance(row,dict) and row.keys()=={"level","days","percent"}
                and all(type(v) is int for v in row.values())
                and last_level < row["level"] <= 100 and row["days"] > 0
                and last_rate < row["percent"] <= 100, "서클 구간과 비율을 확인하세요.")
        last_level, last_rate = row["level"], row["percent"]
    require(stages[0]["level"]==1 and last_rate==100)
    rates = c["regionXpPercent"]
    require(isinstance(rates,list) and len(rates)==5 and all(type(x) is int and 0<=x<=100 for x in rates)
            and rates[0]==100 and rates==sorted(rates,reverse=True), "지역 XP 비율을 확인하세요.")
    require(isinstance(c["questMembers"], dict))
    for r in c["questMembers"].values():
        require(isinstance(r, dict) and isinstance(r.get("name"), str)
                and type(r.get("level")) is int and 1 <= r["level"] <= c["maxLevel"])
        stats = r.get("attributes", {})
        require(isinstance(stats,dict) and stats.keys() <= set("str vit agi focus int wis".split())
                and all(type(v) is int and 0 <= v <= 50 for v in stats.values())
                and sum(stats.values()) <= c["initialPoints"]+(r["level"]-1)*c["pointsPerLevel"])
    return c


def threshold(c, level):
    n = level - 1
    return n*c["baseXp"] + c["increment"]*n*(n-1)//2


def refresh(o, c):
    g = o["growth"]
    level = g["level"]
    circle = stage(c,level)
    following = c["circles"][circle] if circle<5 else None
    g.update(circle=circle, circlePercent=c["circles"][circle-1]["percent"],
             nextCircle=following if following and following["level"]<=c["maxLevel"] else None)
    g["needed"] = 0 if level >= c["maxLevel"] else c["baseXp"] + (level-1)*c["increment"]
    g["used"] = sum(o["attributes"].values()) - sum(g["base"].values())
    g["unused"] = max(0, g["points"] - g["used"])
    g["nextReset"] = g["lastReset"] + c["resetDays"]*DAY if g["lastReset"] else 0
    return g


def initialize(user, c, now):
    for name, o in user["owned"].items():
        m = user["state"]["members"][name]
        if "growth" not in o:
            level = max(1, min(c["maxLevel"], o.get("level", m.get("level", 1))))
            o["growth"] = dict(level=level, xp=0, total=threshold(c, level), started=now,
                               points=c["initialPoints"]+(level-1)*c["pointsPerLevel"],
                               base=o["attributes"].copy(), lastReset=0, reached={}, history=[], fractions=0)
            award(user, [name], o.get("xp",m.get("xp", 0)), "legacy", now, c)
        refresh(o, c)
        m["xp"] = o["growth"]["total"]


def award(user, names, pool, kind, now, c, failed=False, seconds=0, recommended=None):
    passive = kind in ("physical", "mental", "training", "gather")
    if len(names)>1:
        pool = pool*(100+c["extraMemberPercent"]*(len(names)-1))//100
    share, remainder = divmod(pool, len(names))
    results = []
    for index, name in enumerate(names):
        o = user["owned"][name]
        g = refresh(o, c)
        previous = g["circle"]
        rate = region_rate(c,previous,recommended)
        old, points = g["level"], g["points"]
        amount = share + int(index < remainder)
        if seconds:
            amount, g["fractions"] = divmod(g["fractions"] + seconds*c["hourly"][kind], 3600)
        if rate != 100:
            amount, g["regionRemainder"] = divmod(amount*rate+g.get("regionRemainder",0),100)
        if failed:
            key = "dungeonKeep" if kind == "dungeon" else "battleKeep"
            amount = 0 if now < g.get("retryAt", 0) else amount*c[key]//100
            if amount:
                g["retryAt"] = now+c["failureCooldownMinutes"]*60000
        amount = min(amount, max(0, threshold(c,c["maxLevel"])-threshold(c,old)-g["xp"]))
        g["xp"] += amount
        g["total"] += amount
        while g["needed"] and g["xp"] >= g["needed"]:
            g["xp"] -= g["needed"]
            g["level"] += 1
            g["points"] += c["pointsPerLevel"]
            g["reached"][str(g["level"])] = now-g["started"]
            before = g["circle"]
            refresh(o, c)
            if before != g["circle"] and kind!="legacy":
                g.setdefault("promotions", []).append(dict(at=now, level=g["level"], previous=before,
                    circle=g["circle"], percent=g["circlePercent"]))
        user["state"]["members"][name]["xp"] = g["total"]
        event = dict(name=name, at=now, kind=kind, passive=passive, failed=failed, xp=amount,
                     level=g["level"], levels=g["level"]-old, points=g["points"]-points)
        event.update(circle=g["circle"], regionPercent=rate)
        if previous != g["circle"]:
            event.update(previousCircle=previous, previousPercent=c["circles"][previous-1]["percent"],
                         circlePercent=g["circlePercent"], role=o.get("profile",{}).get("role"))
        if kind != "legacy":
            bucket = "passiveXp" if passive else "activeXp"
            g[bucket] = g.get(bucket, 0) + amount
            g["history"] = (g["history"]+[event])[-100:]
            totals = g.setdefault("byActivity", {}).setdefault(kind, dict(count=0,xp=0,retained=0))
            totals["count"] += 1
            totals["xp"] += amount
            totals["retained"] += amount if failed else 0
        results.append(event)
    return results


def combat_pool(row, c):
    pool = row.get("xp", 0)
    if row["type"] == "hunt":
        return pool*c["huntMultiplier"]*(100+max(0,row["level"]-1)*c["difficultyPercent"])//100
    return pool


def settle(user, job, cmd, now, c, recommended=None):
    row, party = job["row"], job["party"]
    kind, result = row["type"], job["result"]
    failed = result in ("패배", "무승부")
    if result == "중단" or kind in ("estate", "inn"):
        return []
    seconds = 0
    if kind in c["hourly"]:
        seconds = min(86400, (job["end"]-job["start"])//1000)
        if kind == "training" and row.get("normalXp"):
            seconds = seconds*row["xp"]//row["normalXp"]
        pool = 0
    else:
        pool = combat_pool(row,c)
        if failed:
            progress = cmd.get("progress",0)
            require(type(progress) is int and 0 <= progress <= 10000)
            pool = pool*progress//10000
        elif result == "중도 취소":
            pool = job["cancellation"]["rewards"].get("xp",0)
        elif kind == "quest":
            pool += c["questBonus"]
    return award(user, party, pool, kind, now, c, failed, seconds, recommended)


def invest(o, stats, now, c, item=False):
    g = refresh(o,c)
    require(all(g["base"][k] <= v <= 50 for k,v in stats.items()))
    require(sum(stats.values()) <= sum(g["base"].values())+g["points"])
    if stats == o["attributes"]:
        return
    if any(v < o["attributes"][k] for k,v in stats.items()):
        require(now >= g["nextReset"] or (item and c["allowResetItem"]), "초기화 대기 중입니다.")
        g["lastReset"] = now
    g.setdefault("investments", []).append(dict(at=now, attributes=stats.copy()))
    o["attributes"] = stats
    refresh(o,c)
