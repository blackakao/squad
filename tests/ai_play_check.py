"""Read-only audit: python tests/ai_play_check.py RUN_ID [OTHER_RUN_ID]."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from region_store import RegionStore
from user_store import UserStore
from ai_play import COMMANDS_PER_HOUR


def audit(run):
    files = RegionStore(ROOT/"data"/"users"/"ai"/run)
    report = files.read("report",None)
    bots = report["bots"]
    assert files.read("status",None)["status"]=="완료"
    assert len({b["id"] for b in bots})==len(bots)==report["settings"]["count"]
    users = UserStore(RegionStore(files.root/"data"))
    # Replay duplicate requests against read-only in-memory copies only.
    users.save = lambda _: sys.exit("unexpected write")
    users.finish_trade = lambda: None
    for b in bots:
        assert not b["errors"] and b["elapsedMs"]==report["settings"]["hours"]*3600000
        assert users.load(b["id"])==b["final"]
        assert b["initial"]["state"]["gold"]+b["income"]-b["expense"]==b["final"]["state"]["gold"]
        events = b["events"]
        if b.get("statPolicy") and not b.get("stopped"):
            stats = {n:c["attributes"] for n,c in b["initial"]["owned"].items()}
            invested = 0
            for event in events:
                if event["op"] == "hire":
                    for name in event["members"]:
                        stats.setdefault(name,dict.fromkeys(("str","vit","agi","focus","int","wis"),0))
                if event["op"] != "customize":
                    continue
                assert event["investments"] or event.get("upgrades")
                for change in event["investments"]:
                    name = change["name"]
                    assert stats[name] == change["before"]
                    stats[name] = change["after"]
                    assert all(change["before"][k] <= v <= 50 for k,v in stats[name].items())
                    assert sum(stats[name].values())-sum(change["before"].values()) == change["spent"] > 0
                    invested += change["spent"]
            for name,c in b["final"]["owned"].items():
                assert stats[name] == c["attributes"]
                assert not c["growth"]["unused"] or min(stats[name].values()) == 50
            assert invested == sum(c["growth"]["used"]-b["initial"]["owned"].get(n,{}).get("growth",{}).get("used",0)
                                   for n,c in b["final"]["owned"].items())
            print("stat investment:", invested, "P")
        assert len(events)<=report["settings"]["hours"]*COMMANDS_PER_HOUR and b["expense"]<=100000
        claims = [e["job"] for e in events if e["op"]=="claim"]
        assert len(claims)==len(set(claims))
        waves = [(e["args"]["attempt"],e["args"]["wave"]) for e in events if e["args"].get("action")=="result"]
        assert len(waves)==len(set(waves))==len(b["battles"])
        state = b["final"]["state"]
        revision = [users.game.read("regions",{})["version"],state["version"]]
        def reject(message, **cmd):
            try:
                users.play(b["id"],dict(userId=b["id"],revision=revision,**cmd))
            except ValueError as exc:
                assert message in str(exc),exc
            else:
                raise AssertionError("duplicate accepted")
        if claims and not state["travel"]:
            reject("이미 처리",op="claim",id=claims[-1])
        if waves:
            a=b["final"]["dungeonRuns"][-1]
            reject("변경된 공략",op="dungeon",action="result",id=a["dungeonId"],attempt=a["id"],wave=waves[0][1])
        print(b["guild"],len(events),len(claims),len(waves),len(b["visits"]),b.get("idleMs"))
    return report


if __name__=="__main__":
    first=audit(sys.argv[1])
    if len(sys.argv)>2:
        assert first==audit(sys.argv[2]),"different reports"
