"""Deterministic per-recruit scenarios. Run: python -m tools.growth_sim"""
import json
import fatigue
from pathlib import Path
from growth import DEFAULT, DAY, initialize, settle, award, invest, validate

ROOT = Path(__file__).resolve().parents[1] / "data"


def recruit():
    user = dict(owned={"AI":dict(attributes=dict.fromkeys("str vit agi focus int wis".split(),0))},
                state=dict(members={"AI":dict(xp=0)}))
    return user


def simulate(config, hours, hunts, clears, party_size=1):
    rows = json.loads((ROOT/"regions.json").read_text(encoding="utf8"))["rows"]
    hunt = min((r for r in rows if r["type"]=="hunt"),key=lambda r:r["level"])
    gym = next(r for r in rows if r["type"]=="training")
    dungeons = [d for d in json.loads((ROOT/"dungeons.json").read_text(encoding="utf8"))
                if not d.get("test") and d["limit"]==1 and d["days"]==1]
    user = recruit()
    for i in range(1,party_size):
        user["owned"][str(i)]=recruit()["owned"]["AI"]
        user["state"]["members"][str(i)]=dict(xp=0)
    initialize(user,config,0)
    own = user["owned"]["AI"]
    g = own["growth"]
    street = next(r for r in rows if r["type"]=="lodging" and r["name"]=="노숙")
    member = user["state"]["members"]["AI"]
    member["fatigue"] = 0
    rests = 0
    for day in range(365):
        now = day*DAY

        def activity(row, seconds):
            nonlocal now, rests
            if row["type"] in ("hunt","dungeon") and member["fatigue"]>=50:
                while member["fatigue"]:
                    fatigue.apply({"AI":member}, ["AI"], fatigue.points(street))
                    now += street["seconds"]*1000
                    rests += 1
            assert not fatigue.blocked(member)
            fatigue.apply({"AI":member}, ["AI"], fatigue.points(row, seconds))
            now += seconds*1000

        activity(gym,hours*3600)
        settle(user,dict(row=gym,party=["AI"],start=day*DAY,end=now,result="완료"),{},now,config)
        party=list(user["owned"])
        for i in range(hunts):
            party=party[1:]+party[:1]
            activity(hunt,120)
            settle(user,dict(row=hunt,party=party,result="승리"),{},now,config)
        for d in dungeons[:clears]:
            for wave in d["waves"]:
                activity(dict(type="dungeon"),600/len(d["waves"]))
            pool = len(d["waves"])*config["waveXp"]+d["rewards"]["xp"]*config["clearPercent"]//100
            award(user,["AI"],pool,"dungeon",now,config)
        while member["fatigue"]:
            fatigue.apply({"AI":member}, ["AI"], fatigue.points(street))
            now += street["seconds"]*1000
            rests += 1
        assert now <= (day+1)*DAY
        stats = own["attributes"].copy()
        left = g["unused"]
        for k in stats:
            delta = min(left,50-stats[k])
            stats[k] += delta
            left -= delta
        invest(own,stats,now,config)
        if not day:
            daily = g["total"]
        if not g["needed"]:
            return dict(days=day+1,daily=daily,member=g,rests=rests/(day+1))
    raise ValueError("365일 안에 도달하지 못함")


if __name__=="__main__":
    path=ROOT/"growth.json"
    config=validate(json.loads(path.read_text(encoding="utf8")) if path.exists() else DEFAULT)
    from itertools import accumulate
    print("Target days:",list(accumulate(row["days"] for row in config["circles"])))
    for name, pattern in dict(low=(4,4,0),normal=(16,14,1),high=(16,40,2),passive=(16,0,0),party=(16,14,1,3)).items():
        report=simulate(config,*pattern)
        g=report["member"]
        print(name,report["daily"],report["days"],report["rests"],
              [round(g["reached"][str(row["level"])]/DAY,3) for row in config["circles"][1:] if row["level"]<=config["maxLevel"]],
              round(g["reached"].get(str(config["maxLevel"]),0)/DAY,3))
