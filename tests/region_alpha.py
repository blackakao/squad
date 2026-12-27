"""Run ONLY against an empty disposable server copy. Leaves demo data for UI checks."""
import json
import sys
import time
import urllib.request
import urllib.error

url = sys.argv[1] + "/api/"
revision = None


def call(op, reject=False, **args):
    global revision
    body = json.dumps(dict(op=op, revision=revision, **args)).encode()
    try:
        with urllib.request.urlopen(url+"region", body) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        if reject and error.code == 400:
            return
        raise RuntimeError(error.read()) from error
    assert not reject
    revision = result["revision"]
    return result


def add(kind, name, **fields):
    row = dict(type=kind, name="TEST "+name, **fields)
    return call("save", row=row)["rows"][-1]["id"]


initial = call("sync")
assert not initial["rows"] and revision == [0, 0]
characters = json.load(urllib.request.urlopen(url+"characters"))
hero = characters[0]["name"]
monster = json.load(urllib.request.urlopen(url+"monsters"))[0]["label"]
a, b = [add("region", n, description="") for n in ("A", "B")]
x, y = [add("hub", n, region=r, description="") for n, r in (("X", a), ("Y", b))]
add("tier", "I", region=a, threshold=1, benefits="")
category = add("goodsCategory", "Materials", description="")
call("save", True, row=dict(type="goods", name="Missing", description=""))
call("save", True, row=dict(type="goods", name="Unknown", category=x, description=""))
goods = add("goods", "G", category=category, description="")
call("delete", True, id=category)
call("save", id=category, row=dict(type="goodsCategory", name="Renamed", description=""))
other_category = add("goodsCategory", "Other", description="")
call("save", id=goods, row=dict(type="goods", name="TEST G", category=other_category, description=""))
call("delete", id=category)
supply = add("supply", "S", description="")
shop = add("shop", "Shop", hub=x, supply=supply, cost=1, enabled=True)
club = add("club", "Club", hub=x, character=hero, growth="", cost=0, minimum=0)
add("auction", "Auction", hub=x)
inn = add("inn", "Inn", hub=x, cost=0, grade="I", seconds=1, fatigue=100, notes="")
lodging = add("lodging", "Shared", cost=1, grade="II", seconds=1, fatigue=50, notes="")
link = add("lodgingLink", "X", hub=x, lodging=lodging)
other = add("lodgingLink", "Y", hub=y, lodging=lodging)
call("save", True, row=dict(type="lodgingLink", name="duplicate", hub=x, lodging=lodging))
call("delete", True, id=lodging)
call("save", id=lodging, row=dict(type="lodging", name="Updated", grade="II", cost=0, seconds=1, fatigue=50, notes="TEST"))
patrol = add("patrol", "Patrol", hub=x, seconds=1, difficulty="I", gold=10, rep=2, xp=1)
gather = add("gather", "Gather", hub=x, seconds=1, required=1, chance=100, quantity=2, goods=goods, method="fish")
hunt = add("hunt", "Loot", hub=x, monsters=[monster], xp=5, gold=0, level=1, goods=goods, quantity=1)
for hub, level in ((x, 1), (y, 2)):
    add("hunt", "Hunt", hub=hub, monsters=[monster]*level, xp=level, gold=level, level=level)
buy = add("market", "Market X", hub=x, goods=goods, cost=2, bid=1)
sell = add("market", "Market Y", hub=y, goods=goods, cost=6, bid=5)
via = add("transport", "T", factor=0.5, cost=1, conditions="")
out, back = [add("route", n, hub=u, destination=v, seconds=2, transports=[via], enabled=True)
             for n,u,v in (("XY",x,y), ("YX",y,x))]
call("delete", True, id=goods)
call("enter", id=x)
empty = [t["name"] for t in initial["teams"] if not t["party"]]
if len(empty) >= 2:
    first, second = empty[:2]
    for team in (first, second):
        call("deploy", hub=x, team=team, party=[hero])
    first_job = call("start", id=hunt, team=first, party=[hero])["state"]["jobs"][0]["id"]
    call("start", True, id=hunt, team=first, party=[hero])
    call("withdraw", True, team=first)
    second_job = call("start", id=hunt, team=second, party=[hero])["state"]["jobs"][0]["id"]
    call("resolve", True, id=second_job, result="승리", vitals={hero:dict(hp=6000, mp=7000, st=10001)})
    call("resolve", id=second_job, result="승리", vitals={hero:dict(hp=6000, mp=7000, st=3500)})
    call("cancel", id=first_job)
    roster = call("sync")["state"]["teamMembers"]
    assert roster[first][hero] == dict(hp=10000, mp=10000, fatigue=100, xp=0)
    assert roster[second][hero] == dict(hp=6000, mp=7000, st=3500, fatigue=100, xp=5)
    for team in (first, second):
        call("withdraw", team=team)
    call("selectHub", id=y)
    moved = call("deploy", hub=y, team=second, party=[hero])["state"]
    assert moved["teamMembers"][second][hero]["xp"] == 5
    call("withdraw", team=second)
    call("selectHub", id=x)
call("hire", id=club)
call("hire", True, id=club)
call("buy", True, id=shop)
call("start", True, id=other, party=[hero])
for action in (patrol, gather, inn, link):
    job = call("start", id=action, party=[hero])["state"]["jobs"][0]["id"]
    call("start", True, id=action, party=[hero])
    call("claim", True, id=job)
    time.sleep(1.1)
    state = call("claim", id=job)["state"]
    if action == link:
        assert state["jobs"][0]["row"]["name"] == "Updated"
        assert state["jobs"][0]["row"]["type"] == "inn"
        assert state["jobs"][0]["row"]["notes"] == "TEST"
        assert state["members"][hero]["fatigue"] == 100
    call("claim", True, id=job)
prior_loot = int(len(empty) >= 2)
assert state["rep"][a] == 2 and state["bag"][goods] == 2 + prior_loot
assert state["members"][hero]["xp"] == 1
for result, xp, quantity in (("패배",1,2), ("승리",6,3)):
    job = call("start", id=hunt, party=[hero])["state"]["jobs"][0]["id"]
    args = dict(id=job, result=result, vitals={hero:dict(hp=10000, mp=9000)})
    state = call("resolve", **args)["state"]
    assert state["members"][hero]["xp"] == xp and state["bag"][goods] == quantity + prior_loot
    call("resolve", True, **args)
call("delete", id=link)
call("delete", True, id=lodging)
call("delete", id=other)
call("delete", id=lodging)
call("buy", id=shop)
call("buy", id=buy)
if empty and len(characters) > 1:
    partner = characters[1]["name"]
    call("deploy", hub=x, team=empty[0], party=[hero, partner])
    rest = call("start", id=inn, team=empty[0], party=[hero])["state"]["jobs"][0]
    field = call("start", id=gather, team=empty[0], party=[partner])["state"]["jobs"][0]
    assert rest["party"] == [hero] and field["party"] == [partner]
    call("travel", True, id=out, via=via)
    time.sleep(1.1)
    for job in (rest, field):
        call("claim", id=job["id"])
call("travel", id=out, via=via)
call("travel", True, id=out, via=via)
call("buy", True, id=buy)
time.sleep(1.1)
arrival = call("sync")["state"]
assert arrival["hub"] == y
if empty and len(characters) > 1:
    assert arrival["deployments"][0]["hub"] == y
    assert arrival["deployments"][0]["party"] == [hero, partner]
assert call("sell", id=sell)["state"]["gold"] == 11
call("travel", id=back, via=via)
print("region API OK")
