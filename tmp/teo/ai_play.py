"""Private, single-worker AI runs. Only the child process installs virtual dependencies."""
import json
import os
import random
import re
import shutil
import subprocess
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import dungeon_store
import region_store
import user_store
from region_store import RegionStore, require

def choose_equipment(view, policy):
    """Reserve worn copies first; replace only when a legal spare improves the loadout."""
    from collections import Counter
    free = Counter(view["counts"])
    for c in view["characters"]:
        free.subtract(policy.quantities(c["equipment"], policy.single(c)))

    def score(item):
        return sum(item.get(k,0) for k in ("atk","magic","defense","resistance","speed")) + sum(
            item.get(k,0) for k in ("hp","mp","st")) / 10

    upgrades = []
    for c in view["characters"]:
        gear = c["equipment"]
        single = policy.single(c)
        slots = ["mainWeapon","subWeapon","top","bottom","accessory","special"]
        slots.extend(k for k in gear if k not in slots)
        for slot in slots:
            old = policy.items.get(gear.get(slot), {})
            if not single and slot in ("mainWeapon","subWeapon") and old.get("handType")=="twoHand":
                if slot=="subWeapon":
                    continue
            best = None
            for key,count in free.items():
                item = policy.items[key]
                if count<=0 or item["requiredCircle"]>c["growth"]["circle"] or not policy.allowed(c,slot,item):
                    continue
                trial = gear.copy()
                if not single and slot in ("mainWeapon","subWeapon"):
                    if old.get("handType")=="twoHand":
                        trial["subWeapon"] = ""
                    if item.get("handType")=="twoHand":
                        if slot=="subWeapon":
                            continue
                        trial["subWeapon"] = key
                trial[slot] = key
                delta = policy.quantities(trial,single)
                delta.subtract(policy.quantities(gear,single))
                gain = sum(n*score(policy.items[k]) for k,n in delta.items())
                if gain>0 and (not best or gain>best[0]):
                    best = gain, trial, delta
            if best:
                gain, trial, delta = best
                gear.update(trial)
                if c["equipmentSets"]:
                    c["equipmentSets"][c["activeEquipmentSet"]]["equipment"] = gear
                free.subtract(delta)
                upgrades.append(dict(name=c["name"],slot=slot,item=gear[slot]))
    return upgrades


ROOT = Path(__file__).resolve().parent
STYLES = ["전투형", "경제형", "균형형"]
COMMANDS_PER_HOUR = 96
active = None


def manage(data, cmd):
    global active
    base = data / "users" / "ai"
    base.mkdir(parents=True, exist_ok=True)
    require(base.resolve() == data.resolve() / "users" / "ai", "실행 기록 경로를 확인하세요.")
    runs = sorted((p for p in base.iterdir() if re.fullmatch(r"[0-9]{8}-[0-9]{6}-[0-9]{6}", p.name)
                   and p.is_dir() and p.resolve() == base.resolve() / p.name), reverse=True)
    op = cmd["op"]
    if op == "clear":
        # Only remove the exact finished runs shown in the confirmation dialog.
        ids = cmd.get("ids")
        require(isinstance(ids, list) and ids and all(isinstance(k, str) for k in ids))
        targets = [p for p in runs if p.name in ids]
        require(len(targets) == len(ids), "실행 목록이 변경되었습니다. 다시 확인하세요.")
        for path in targets:
            status = RegionStore(path).read("status", {})
            require(status.get("id") == path.name and status.get("status")
                    and status["status"] != "실행 중", "실행 중이거나 확인되지 않은 기록입니다.")
        for path in targets:
            shutil.rmtree(path)
        return dict(removed=len(targets))
    if op == "start":
        require(not active or active.poll() is not None, "이미 실행 중입니다.")
        require(len(runs) < 30, "보관 한도 30회: 필요한 결과를 저장한 뒤 기록을 비우세요.")
        for k, low, high in [("count",1,10), ("hours",1,72), ("seed",0,4294967295)]:
            require(type(cmd[k]) is int and low <= cmd[k] <= high, k)
        require(cmd["style"] in STYLES + ["혼합"])
        run = base / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        dest = run / "data"
        dest.mkdir(parents=True)
        settings = {k:cmd[k] for k in ("count","hours","seed","style")}
        RegionStore(run).save("status", dict(id=run.name, status="실행 중", settings=settings, done=0))
        try:
            for name in "regions world-navigation characters items skills growth user-start monsters dungeons categories factions st-rules stat-rules base-stats runes synergies".split():
                src = data / (name+".json")
                if src.exists():
                    shutil.copyfile(src, dest/src.name)
            (dest/"entities").mkdir()
            for src in (data/"entities").glob("*.json"):
                shutil.copyfile(src, dest/"entities"/src.name)
            active = subprocess.Popen([sys.executable, "-B", str(ROOT/"ai_play.py")], cwd=run,
                                      env=dict(os.environ, PYTHONHASHSEED="0"))
            active.run_id = run.name
        except Exception as exc:
            RegionStore(run).save("status", dict(id=run.name,status=str(exc),settings=settings,done=0))
            raise
        return dict(id=run.name)
    if op == "list":
        result = []
        for run in runs:
            status = RegionStore(run).read("status", None)
            if status:
                status["canClear"] = status["status"] != "실행 중" and status["id"] == run.name
                if status["status"] == "실행 중" and not (active and active.run_id == run.name and active.poll() is None):
                    status["status"] = "프로세스 종료"
                result.append(status)
        return result
    run = next((p for p in runs if p.name == cmd["id"]), None)
    require(run is not None)
    if op == "stop":
        (run/"stop").touch()
        return {}
    if op == "catalog":
        snapshot = RegionStore(run / "data")
        rows = snapshot.read("regions", {}).get("rows", [])
        return {r["id"]: dict(name=r.get("name"), type=r.get("type"))
                for r in rows + snapshot.read("items", []) if r.get("id")}
    require(op == "report")
    return RegionStore(run).read("report", {})


def allocate_stats(character, weights):
    """Spend only available points; a template supplies preferences, never free stats."""
    stats = character["attributes"].copy()
    for _ in range(character["growth"]["unused"]):
        available = [k for k in stats if stats[k] < 50]
        if not available:
            break
        preferred = [k for k in available if weights.get(k, 0) > 0]
        # Stable tie break, independent of RNG and of the number of settlement steps.
        key = min(preferred or available, key=lambda k: (
            (stats[k]+1)/(weights[k] if preferred else 1), k))
        stats[key] += 1
    return stats


def simulate(store, user, style, hours, stopped):
    key = user["id"]
    start = clock.ms
    end = start + hours*3600000
    events, errors, visits = [], [], []
    report = dict(id=key, guild=user["guild"], style=style, initial=user, events=events,
                  errors=errors, visits=visits, income=0, expense=0, battles=[], dungeon="미시도", stall="")
    settled = set()
    templates = {c["name"]: c.get("attributes") or {} for c in store.game.read("characters", [])}
    report["statPolicy"] = "template-v1"

    policy = user_store.EquipmentPolicy(store.game, {i["id"]:i for i in store.game.read("items", [])})

    def invest():
        if stopped():
            return
        changes, investments = [], []
        upgrades = choose_equipment(view, policy)
        for c in view["characters"]:
            name = c["name"]
            stats = allocate_stats(c, templates.get(name, {}))
            if stats != c["attributes"]:
                investments.append(dict(name=name, before=c["attributes"], after=stats,
                                        spent=sum(stats.values())-sum(c["attributes"].values())))
            # Same default as normalizeEquipmentSets for a new player with no loadout.
            sets = c["equipmentSets"] or [dict(name="세트 1", equipment=c["equipment"])]
            changes.append(dict(name=name, instanceId=c["instanceId"], attributes=stats,
                                equipmentSets=sets, activeEquipmentSet=c["activeEquipmentSet"]))
        if investments or upgrades:
            play("customize", changes=changes)
            events[-1].update(activity="스탯·장비" if upgrades else "스탯 투자", upgrades=upgrades, investments=investments,
                              result=f'{sum(x["spent"] for x in investments)}P 투자')

    def play(op, **args):
        nonlocal view
        require(len(events) < hours * COMMANDS_PER_HOUR, "실행 시간별 행동 상한")
        require(len(events) < COMMANDS_PER_HOUR or events[-COMMANDS_PER_HOUR]["ms"] != clock.ms-start,
                "가상 시간 진행 없이 행동 96회 반복")
        cmd = dict(op=op, userId=key, revision=view.get("revision"), **args)
        before = view.get("state", user["state"])
        if op == "claim":
            require(args["id"] not in settled, "중복 정산")
        try:
            result = store.play(key, cmd)
        except Exception as exc:
            target = args.get("action", args.get("id", ""))
            raise RuntimeError(f"{op} {target}: {type(exc).__name__}: {exc}") from exc
        view = store.play(key, dict(op="sync", userId=key)) if op=="dungeon" else result
        state = view["state"]
        delta = state["gold"]-before["gold"]
        report["income"] += max(delta,0)
        report["expense"] += max(-delta,0)
        if not visits or visits[-1]!=state["hub"]:
            visits.append(state["hub"])
        event = dict(ms=clock.ms-start, op=op, gold=delta, hub=state["hub"],
                     args={k:v for k,v in args.items() if k not in ("events","allies","enemies")},
                     version=state["version"], bag=state["bag"], members=state["members"])
        if op in ("start","claim"):
            job = state["jobs"][0]
            event.update(activity=job["row"]["name"], job=job["id"], result=job.get("result"), end=job["end"])
            if op=="claim":
                settled.add(job["id"])
        if op=="dungeon":
            event["runs"] = [(a["dungeonId"],a["current"],a["status"]) for a in result["runs"]]
        if state["travel"]:
            event["arrival"]=state["travel"]["end"]
        events.append(event)
        return result

    def dungeon():
        options = play("dungeon",action="list")
        d = next((r for r in options["rows"] if not r.get("test") and r["active"] and
                  all(w["packs"] for w in r["waves"])), None)
        if not d or not options["free"]:
            report["dungeon"]="입장 불가: 일반 던전 또는 생존 참가자 없음"
            return
        result = play("dungeon",action="enter",id=d["id"],party=options["free"][:d["limit"]])
        # Two waves, with the normal next-wave transition between them.
        for _ in range(3):
            a = result["runs"][-1]
            report["dungeon"]=f'{d["name"]} {a["current"]}층 {a["status"]}'
            if stopped() or a["status"] in ("clear","failed"):
                return
            args = dict(id=d["id"],attempt=a["id"],wave=a["current"])
            if a["status"]=="won":
                result = play("dungeon",action="next",**args)
                continue
            payload = dict(attempt=a,items=view["items"],characters=view["characters"],seed=random.getrandbits(32))
            proc = subprocess.run(["node",str(ROOT/"ai_wave.cjs")],input=json.dumps(payload).encode(),
                                  capture_output=True,timeout=20)
            if proc.returncode:
                raise ValueError(proc.stderr.decode(errors="replace")[:600])
            if stopped():
                return
            wave = json.loads(proc.stdout)
            token = (a["id"],a["current"])
            require(token not in settled,"중복 전투")
            result = play("dungeon",action="result",**args,**wave)
            settled.add(token)
            alive = [sum(bool(m["alive"]) for m in wave[k]) for k in ("allies","enemies")]
            report["battles"].append(dict(result=wave["result"], survivors=alive,
                cause=("아군 전멸" if not alive[0] else "판정 패배") if wave["result"]=="패배" else ""))
            report["dungeon"]=f'{d["name"]} {a["current"]}층 {result["runs"][-1]["status"]}'
            invest()

    idx = {}
    view = {}
    try:
        play("sync")
        state = view["state"]
        region = next(r["region"] for r in view["rows"] if r["id"]==state["hub"])
        offers = [r for r in view["rows"] if r["type"]=="club" and r.get("enabled",True) and r["hub"]==state["hub"]
                  and r["character"] not in state["members"] and r["minimum"]<=state["rep"].get(region,0)
                  and r["cost"]<=state["gold"]//2]
        if offers and len(state["members"]) < 10 and not stopped():
            play("hire",id=min(offers,key=lambda r:r["cost"])["id"])
        invest()
        if style!="경제형" and not stopped():
            try:
                dungeon()
            except Exception as exc:
                errors.append(f"{clock.ms-start}ms 던전: {exc}")
        cycle = {"전투형":["training","training","physical","gather"],
                 "경제형":["physical","gather","physical","physical"],
                 "균형형":["gather","training","physical"]}[style]
        turn = 0
        while clock.ms < end and not stopped():
            s = view["state"]
            if s["travel"]:
                clock.ms=min(end,s["travel"]["end"])
                play("sync")
                continue
            job = next((j for j in s["jobs"] if not j["claimed"]),None)
            if job:
                clock.ms=min(end,job["end"])
                if clock.ms>=job["end"]:
                    play("claim",id=job["id"])
                    invest()
                continue
            rows = view["rows"]
            idx = {r["id"]:r for r in rows}
            local = [r for r in rows if r.get("hub")==s["hub"] and r.get("enabled",True)]
            party = [n for n,m in s["members"].items() if m["hp"]][:10]
            if not party:
                report["stall"]="생존 캐릭터 없음"
                break
            region = idx[s["hub"]]["region"]
            registered = s.get("nation")==region or s.get("civic",{}).get(region,{}).get("mercenary")
            office = next((r for r in local if r["type"]=="office"),None)
            if office and not registered:
                play("civic",id=office["id"],service="mercenary")
                continue
            if (turn==1 or any(m["fatigue"]>=80 for m in s["members"].values())) and view["basicRest"].get("street") in idx:
                play("start",id=view["basicRest"]["street"],party=[n for n,m in s["members"].items() if m["fatigue"]][:10] or party)
                turn+=1
                continue
            # Avoid spending more than the run allowance, even after earning wages.
            budget = min(s["gold"], 100000-report["expense"])
            routes = [(r,t) for r in local if r["type"]=="route" for t in r["transports"]
                      if idx[t]["cost"]<=budget and r["destination"] not in visits]
            if clock.ms-start>=hours*3000000 and routes:
                r,t=random.choice(routes)
                play("travel",id=r["id"],via=t)
                continue
            wanted = cycle[(turn-int(turn>1))%len(cycle)]
            choices = [r for r in local if r["type"] in cycle and r.get("required",1)<=len(party)
                       and r.get("cost",0)*(len(party) if r["type"]=="training" else 1)<=budget
                       and (r["type"]!="gather" or registered or not any(x["type"]=="office" and
                            idx[x["hub"]]["region"]==region for x in rows))]
            if choices:
                r=random.choice([x for x in choices if x["type"]==wanted] or choices)
                play("start",id=r["id"],party=party,hours=2)
                turn+=1
            elif routes:
                r,t=random.choice(routes)
                play("travel",id=r["id"],via=t)
            else:
                report["stall"]="미방문 경로 소진 · 현지 활동 없음" if not any(r["type"] in cycle for r in local) else "활동 비용·자격·인원 부족"
                break
        if report["stall"] and not stopped() and clock.ms < end:
            report["idleMs"] = end-clock.ms
            clock.ms=end
            play("sync")
    except Exception as exc:
        errors.append(f"{clock.ms-start}ms {type(exc).__name__}: {exc}")
        report["stall"]=errors[-1]
    report.setdefault("idleMs", 0)
    report["stopped"]=stopped()
    report["elapsedMs"]=clock.ms-start
    report["final"]=store.load(key)
    report["places"] = [idx.get(h,{}).get("name",h) for h in visits]
    fights = report["battles"]
    report["winRate"] = sum(f["result"]=="승리" for f in fights)/len(fights) if fights else None
    return report


def worker():
    global clock
    files = RegionStore(Path.cwd())
    status = files.read("status",None)
    settings = status["settings"]
    report = dict(settings=settings,bots=[])
    stopped = Path("stop").exists
    try:
        random.seed(settings["seed"])
        clock = SimpleNamespace(ms=0,time_ns=lambda:clock.ms*1000000)
        user_store.time=clock
        user_store.stamp=lambda:datetime.fromtimestamp(clock.ms/1000,timezone.utc).isoformat()
        ids = SimpleNamespace(uuid4=lambda:uuid.UUID(int=random.getrandbits(128),version=4))
        user_store.uuid=region_store.uuid=dungeon_store.uuid=ids
        game = RegionStore(Path.cwd()/"data")
        store = user_store.UserStore(game)
        rows = game.read("regions",{})["rows"]
        hubs = [r["id"] for r in rows if r["type"]=="hub"]
        hub = max(hubs,key=lambda h:len({r["type"] for r in rows if r.get("hub")==h and
                                         r["type"] in ("office","physical","training","gather")}))
        for i in range(settings["count"]):
            if stopped():
                break
            clock.ms=1798761600000
            user=store.manage(dict(op="random"),start_hub=hub)
            style=STYLES[i%3] if settings["style"]=="혼합" else settings["style"]
            report["bots"].append(simulate(store,user,style,settings["hours"],stopped))
            files.save("report",report)
            status["done"]+=1
            files.save("status",status)
        status["status"]="중단" if stopped() else "완료"
    except Exception as exc:
        status["status"]=f"오류: {exc}"
    files.save("status",status)


if __name__=="__main__":
    worker()
