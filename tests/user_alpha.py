"""Run python tests/user_alpha.py. No writes to the project data directory."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path


def client(jar=None, tab=None):
    browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar if jar is not None else CookieJar()))
    if tab:
        browser.addheaders = [("X-RPG-Tab", tab)]
    return browser


def call(browser, path, body=None, error=None, method=None):
    req = urllib.request.Request(url + path, json.dumps(body).encode() if body is not None else None,
                                 {"Content-Type": "application/json"}, method=method)
    try:
        with browser.open(req, timeout=5) as response:
            assert not error, path
            return json.load(response)
    except urllib.error.HTTPError as exc:
        assert exc.code == error, (exc.code, path, exc.read())


def write(name, obj):
    (data / (name + ".json")).write_text(json.dumps(obj), encoding="utf8")


def run():
    dev, a, b = client(), client(), client()
    call(dev, "/api/users", dict(op="list"), 403)
    for browser in (dev, a, b):
        assert not call(browser, "/api/mode")["player"]
    original = {p: p.read_bytes() for p in data.glob("*.json")}
    assert call(dev,"/api/users",dict(op="growth"))["circles"][0]["percent"] == 20
    # Use a fresh catalogue for schema checks without modifying the real region file.
    original_regions = (data/"regions.json").read_bytes()
    try:
        write("regions",dict(version=1,rows=[]))
        view=call(dev,"/api/region",dict(op="sync"))
        row=dict(type="region",name="Circle",description="")
        view=call(dev,"/api/region",dict(op="save",revision=view["revision"],row=row))
        region_id=view["rows"][0]["id"]
        for value in [1,5,None]:
            change=dict(row,recommendedCircle=value) if value else row
            view=call(dev,"/api/region",dict(op="save",revision=view["revision"],id=region_id,row=change))
            saved=call(dev,"/api/region",dict(op="sync"))["rows"][0]
            assert saved["id"]==region_id and saved.get("recommendedCircle")==value
        call(dev,"/api/region",dict(op="save",revision=view["revision"],id=region_id,row=dict(row,recommendedCircle=6)),400)
    finally:
        (data/"regions.json").write_bytes(original_regions)
    created = []
    for index, browser in enumerate((a, b)):
        name = str(index)
        write("user-start", dict(allowDuplicateGuildNames=False, characters=[heroes[index]["name"]],
                                 items={gear[index]["id"]: 1}, bag={}, gold=10))
        user = call(dev, "/api/users", dict(op="create", name=name, status="active", hub="x"))
        assert user["guild"] == name and user["guildId"] == user["id"]
        assert not user["owned"] and not user["items"] and not user["state"]["members"]
        assert not user["state"]["gold"] and not user["state"]["bag"]
        # Seed distinct inventories only in the isolated fixture for ownership tests.
        hero = heroes[index]
        user["items"] = {gear[index]["id"]: 1}
        user["state"]["gold"] = 40
        user["state"]["members"][hero["name"]] = dict(hp=10000, mp=10000, fatigue=0, xp=0)
        user["owned"][hero["name"]] = dict(instanceId=user["id"], equipmentSets=[],
                                           activeEquipmentSet=0, attributes=dict.fromkeys(hero["attributes"],0) if index==0 else hero["attributes"])
        write("users/" + user["id"], user)
        created.append(user)
        call(dev, "/api/users", dict(op="create", name=name, status="active", hub="x"), 400)
        secret = call(browser, "/api/users", dict(op="test", id=user["id"]))["secret"]
    first, second = [u["id"] for u in created]
    assert first != second

    def sync(browser, key):
        return call(browser, "/api/play", dict(op="sync", userId=key))

    x, y = sync(a, first), sync(b, second)
    # Two developer pages, two independent play sessions, one browser cookie jar.
    jar = CookieJar()
    admin = client(jar, "a"*32)
    other = client(jar, "b"*32)
    for page in (admin, other):
        assert not call(page, "/api/mode")["player"]
    one = call(other, "/api/users", dict(op="test", id=first))
    two = call(other, "/api/users", dict(op="test", id=second))
    tab_a, tab_b = client(jar, one["tab"]), client(jar, two["tab"])
    assert call(tab_a, "/api/mode")["id"] == first
    assert call(tab_b, "/api/mode")["id"] == second
    assert call(admin, "/api/region", dict(op="sync"))["rows"] == x["rows"]
    call(tab_a, "/api/region", dict(op="sync"), 403)
    call(tab_b, "/api/users", dict(op="list"), 403)
    call(tab_a, "/api/play", dict(op="sync", userId=second), 400)
    call(tab_a, "/api/leave", dict(secret=one["secret"]))
    call(tab_a, "/api/region", dict(op="sync"), 403)
    assert not call(other, "/api/mode")["player"]
    assert sync(tab_b, second)["id"] == second
    call(tab_b, "/api/leave", dict(secret=two["secret"]))
    owned = x["characters"][0]
    assert not any(owned["attributes"].values()) and not owned["equipment"] and not owned["skillSelections"]
    options = [s["id"] for s in skills if s.get("className")==owned["name"] and s.get("slot")=="optional"]
    assert not set(options).intersection(owned["skillIds"])
    altered = dict(heroes[0], role="tank", skillIds=[], skillSelections={"test":"x"}, attributes={"str":50})
    write("characters", [altered, *heroes[1:]])
    assert sync(a, first)["characters"][0] == owned
    (data / "characters.json").write_bytes(original[data / "characters.json"])
    select = dict(op="skills", userId=first, revision=x["revision"], name=owned["name"],
                  instanceId=owned["instanceId"], skillSelections={}, optionalSkillIds=options[:1])
    call(a, "/api/play", dict(select, optionalSkillIds=options[:4]), 400)
    call(a, "/api/play", dict(select, optionalSkillIds=["foreign"]), 400)
    call(a, "/api/play", dict(select, instanceId=y["characters"][0]["instanceId"]), 400)
    call(a, "/api/play", select)
    x = sync(a, first)
    assert options[0] in x["characters"][0]["skillIds"]
    assert x["rows"] == y["rows"] and x["characters"][0]["name"] != y["characters"][0]["name"]
    assert set(x["counts"]).isdisjoint(y["counts"]) and len(x["items"]) == 1
    for path in ("/api/characters", "/api/items", "/data/users/"+second+".json", "/data/characters.json"):
        call(a, path, error=403)
    call(a, "/api/users", dict(op="list"), 403)
    call(a, "/api/region", dict(op="sync"), 403)
    call(a, "/api/characters", [], 403, "PUT")
    call(a, "/api/play", dict(op="sync", userId=second), 400)
    cmd = dict(userId=first, revision=x["revision"])
    for op in ("selectHub", "deploy", "save", "adjust"):
        call(a, "/api/play", dict(cmd, op=op), 400)
    deposit = dict(cmd, op="deposit", id="bank", asset="items", item=gear[0]["id"], amount=1)
    stored = call(a, "/api/play", deposit)
    assert not stored["counts"] and stored["vaultNames"][gear[0]["id"]]==gear[0]["name"]
    restored = call(a, "/api/play", dict(deposit, op="withdrawVault", revision=stored["revision"]))
    assert restored["counts"]==x["counts"]
    cmd["revision"]=restored["revision"]
    change = dict(x["characters"][0], equipmentSets=[dict(name="I", equipment={"mainWeapon":gear[1]["id"]})])
    call(a, "/api/play", dict(cmd, op="customize", changes=[change]), 400)
    call(a, "/api/play", dict(cmd, op="customize", changes=y["characters"]), 400)
    change["equipmentSets"][0]["equipment"]["mainWeapon"] = gear[0]["id"]
    change["attributes"] = dict(str=10, vit=0, agi=0, focus=0, int=0, wis=0)
    assert owned["growth"]["unused"] == 3 and y["characters"][0]["attributes"] == heroes[1]["attributes"]
    call(a, "/api/play", dict(cmd, op="customize", changes=[change]), 400)
    change["attributes"]["str"] = 3
    saved = call(a, "/api/play", dict(cmd, op="customize", changes=[change]))
    call(a, "/api/play", dict(deposit, revision=saved["revision"]), 400)
    offer = dict(cmd, op="buyGear", id="gear", item=gear[0]["id"], revision=saved["revision"])
    call(a, "/api/play", dict(offer, op="sellGear"), 400)
    call(a, "/api/play", dict(offer, item=gear[0]["id"].split(":")[0]), 400)
    call(a, "/api/play", dict(offer, id="bank"), 400)
    extra = call(a, "/api/play", dict(offer, price=0))
    assert extra["state"]["gold"] == 20 and extra["counts"][offer["item"]] == 2
    call(a, "/api/play", offer, 400)
    sold = call(a, "/api/play", dict(offer, op="sellGear", revision=extra["revision"]))
    assert sold["state"]["gold"] == 30 and sold["counts"] == saved["counts"]
    buy = dict(cmd, op="buy", id="market", revision=sold["revision"])
    call(a, "/api/play", dict(buy, userId=second), 400)
    bought = call(a, "/api/play", buy)
    call(a, "/api/play", buy, 400)
    moved = call(a, "/api/play", dict(cmd, op="travel", id="road", via="foot", revision=bought["revision"]))
    assert moved["state"]["travel"]["path"] == [[12,34]]
    assert moved["state"]["travel"]["destination"] == "y"
    assert sync(b, second)["state"] == y["state"]
    time.sleep(1.1)
    result = sync(a, first)
    assert result["state"]["hub"] == "y" and result["state"]["bag"] == {"goods":1}
    assert result["characters"][0]["attributes"]["str"] == 3
    assert options[0] in result["characters"][0]["skillIds"]
    assert result["characters"][0]["equipment"]["mainWeapon"] == gear[0]["id"]
    declare = dict(userId=first, revision=result["revision"], op="civic", id="office", service="declare")
    call(a, "/api/play", dict(declare, item=gear[1]["id"]), 400)
    call(a, "/api/play", dict(declare, item=gear[0]["id"]))
    assert sync(a, first)["state"]["civic"]["r"]["declared"] == [gear[0]["id"]]
    assert "civic" not in sync(b, second)["state"]
    assert sync(b, second)["characters"] == y["characters"]
    def rest_command(op, key, status=None, **args):
        current = sync(a, first)
        return call(a, "/api/play", dict(userId=first, revision=current["revision"], op=op, id=key, **args), status)
    party = [result["characters"][0]["name"]]
    rest_command("start", "camp", 400, party=party)
    for key, amount in (("street",20), ("camp",40)):
        if key == "camp":
            rest_command("buy", "store")
        started = rest_command("start", key, party=party)
        job = started["state"]["jobs"][0]
        assert job["row"]["hub"] == "y" and job["row"]["fatigue"] == amount
        time.sleep(1.1)
        settled = rest_command("claim", job["id"])
        rest_command("claim", job["id"], 400)
    assert settled["state"]["bag"]["tent"] == 1
    import dungeon_alpha
    dungeon_alpha.check(call, dev, a, b, sync(a, first), sync(b, second))
    rules = call(dev,"/api/users",dict(op="growth"))
    assert rules["baseXp"] == 100 and rules["maxLevel"] == 50
    call(dev,"/api/users",dict(op="growth",settings=dict(rules,baseXp=0)),400)
    call(a,"/api/users",dict(op="growth",settings=rules),403)
    # Reset, then transfer the complete recruit including the cooldown and XP.
    def play(browser, key, op, **args):
        return call(browser, "/api/play", dict(op=op,userId=key,revision=sync(browser,key)["revision"],**args))
    hero = sync(a, first)["characters"][0]
    hero.update(attributes=dict.fromkeys(hero["attributes"],0),equipmentSets=[dict(name="I",equipment={})],activeEquipmentSet=0)
    reset = play(a, first, "customize", changes=[hero])["characters"][0]
    assert reset["growth"]["unused"] == 6 and reset["growth"]["nextReset"]
    play(b, second, "travel", id="road", via="foot")
    time.sleep(1.1)
    listing = play(a, first, "listMember", name=hero["name"], price=1)["market"][0]
    purchased = play(b, second, "buyMember", token=listing["token"])
    assert purchased["characters"][-1]["growth"] == reset["growth"]
    call(b,"/api/play",dict(op="buyMember",userId=second,revision=purchased["revision"],token=listing["token"]),400)
    assert not sync(a, first)["characters"]
    assert purchased["characters"][-1]["instanceId"] == hero["instanceId"]
    assert purchased["characters"][-1]["growth"]["circle"] == 1
    workout = play(b,second,"start",id="gym",hours=16,party=[hero["name"]])
    fixture = json.loads((data/"users"/(second+".json")).read_text(encoding="utf8"))
    job = fixture["state"]["jobs"][0]
    for field in ("start","end"):
        job[field] -= 16*3600000
    write("users/"+second,fixture)
    earned = play(b,second,"claim",id=job["id"])
    assert earned["state"]["jobs"][0]["growth"][0]["xp"] == 960
    synced = sync(b,second)
    assert synced["state"]["members"][hero["name"]]["fatigue"] == 100
    assert synced["characters"][-1]["fatigueRate"] == 0
    call(b,"/api/play",dict(op="start",id="gym",party=[hero["name"]],userId=second,revision=synced["revision"]),400)
    assert synced["characters"][-1]["growth"]["total"] == 1112
    assert synced["characters"][-1]["growth"]["passiveXp"] == 960
    call(b,"/api/play",dict(op="claim",userId=second,revision=synced["revision"],id=job["id"]),400)
    call(b, "/api/leave", dict(secret="wrong"), 403)
    call(b, "/api/leave", dict(secret=secret))
    assert len(call(b, "/api/users", dict(op="list"))["users"]) == 2
    random_user = call(dev, "/api/users", dict(op="random"))
    assert random_user["name"] == random_user["guild"] and random_user["id"] not in (first, second)
    assert len(random_user["name"]) == 6 and all("가" <= c <= "힣" for c in random_user["name"])
    state = random_user["state"]
    assert state["hub"] in ("x", "y") and 100 <= state["gold"] <= 10000
    assert 1 <= len(random_user["owned"]) <= 5 and state["members"].keys() == random_user["owned"].keys()
    assert all(not any(c["attributes"].values()) and not c["optionalSkillIds"] and not c["skillSelections"]
               for c in random_user["owned"].values())
    random_user.update(guild="legacy", guildId="old-id")
    write("users/" + random_user["id"], random_user)
    edited = call(dev, "/api/users", dict(op="edit", id=random_user["id"], version=state["version"],
                                         name="renamed", status="active"))
    assert edited["name"] == edited["guild"] == "renamed" and edited["guildId"] == "old-id"
    assert edited["owned"] == random_user["owned"]
    extra = next(c["name"] for c in heroes if c["name"] not in edited["owned"])
    roster = list(edited["owned"])
    change = dict(op="edit", id=edited["id"], name=edited["name"], status="active",
                  version=edited["state"]["version"])
    for invalid in ([extra, extra], ["unknown-class"]):
        call(dev, "/api/users", dict(change, members=invalid), 400)
    expanded = call(dev, "/api/users", dict(change, members=roster+[extra]))
    assert expanded["state"]["gold"] == state["gold"] and expanded["items"] == edited["items"]
    assert expanded["state"]["members"][extra] == dict(hp=10000, mp=10000, fatigue=0, xp=0)
    assert expanded["owned"][extra]["profile"]["name"] == extra
    call(dev, "/api/users", dict(change, members=[]), 400)
    change["version"] = expanded["state"]["version"]
    for lock in ("job", "dungeon"):
        fixture = json.loads(json.dumps(expanded))
        if lock == "job":
            fixture["state"]["jobs"] = [dict(claimed=False, party=[extra])]
        else:
            fixture["dungeonRuns"] = [dict(status="ready", party=[expanded["owned"][extra]["instanceId"]])]
        write("users/" + edited["id"], fixture)
        call(dev, "/api/users", dict(change, members=roster), 400)
    write("users/" + edited["id"], expanded)
    edited = call(dev, "/api/users", dict(change, members=roster))
    assert edited["owned"] == random_user["owned"] and edited["state"]["members"] == state["members"]
    call(b, "/api/users", dict(op="test", id=random_user["id"]))
    assert len(sync(b, random_user["id"])["characters"]) == len(state["members"])
    delete = dict(op="delete", id=edited["id"], version=edited["state"]["version"])
    call(dev, "/api/users", dict(delete, version=0), 400)
    call(dev, "/api/users", delete)
    assert not call(b, "/api/mode")["id"]
    assert {u["id"] for u in call(dev, "/api/users", dict(op="list"))["users"]} == {first, second}
    assert call(dev, "/api/region", dict(op="sync"))["state"]["hub"] is None
    assert call(dev, "/api/characters") == heroes
    assert all(p.read_bytes() == original[p] for p in original if p.name != "user-start.json")
    catalog = call(dev,"/api/items")
    roots = json.loads(original[data/"items.json"])
    assert all(i["requiredCircle"]==5 for i in roots)
    assert len(catalog)==len({i["id"] for i in catalog})==len(roots)+4*sum(i["id"].startswith("item_basic_") for i in roots)
    # Fresh club hire, then a server-side balance edit while gear is worn.
    recruit = heroes[0]
    regions = json.loads(original_regions)
    regions["rows"].append(dict(type="club", id="club", hub="x", character=recruit["name"],
                                name="Club", minimum=0, cost=0, growth=""))
    write("regions",regions)
    fresh = call(dev,"/api/users",dict(op="create",name="club",status="active",hub="x"))
    player = client()
    call(player,"/api/mode")
    call(player,"/api/users",dict(op="test",id=fresh["id"]))
    key = fresh["id"]
    view = sync(player,key)
    hire = dict(op="hire",id="club",userId=key,revision=view["revision"])
    hired = call(player,"/api/play",hire)
    c = hired["characters"][0]
    assert view["starters"][recruit["name"]]
    assert c["growth"]["level"]==c["growth"]["circle"]==1
    assert c["equipment"]["mainWeapon"]==gear[0]["id"] and not c["equipment"].get("special")
    assert all(k.endswith(":c1") for k in hired["counts"])
    call(player,"/api/play",dict(hire,revision=hired["revision"]),400)
    assert sync(player,key)["counts"]==hired["counts"]
    catalog[0]["atk"]=159
    next(i for i in catalog if i["id"]==gear[0]["id"])["atk"]=999
    call(dev,"/api/items",catalog,method="PUT")
    assert len(json.loads((data/"items.json").read_text(encoding="utf8")))==len(roots)
    assert next(i for i in sync(player,key)["items"] if i["id"]==gear[0]["id"])["atk"]==31
    config = call(dev,"/api/users",dict(op="growth"))
    config["circles"][0]["percent"]=25
    call(dev,"/api/users",dict(op="growth",settings=config))
    assert next(i for i in sync(player,key)["items"] if i["id"]==gear[0]["id"])["atk"]==39
    path = data/"users"/(key+".json")
    saved = json.loads(path.read_text(encoding="utf8"))
    saved["items"][roots[0]["id"]]=1
    saved["owned"][c["name"]]["equipmentSets"][0]["equipment"]["mainWeapon"]=roots[0]["id"]
    write("users/"+key,saved)
    released = sync(player,key)
    assert not released["characters"][0]["equipment"]["mainWeapon"] and released["counts"]==saved["items"]
    c["equipmentSets"][0]["equipment"]["mainWeapon"]=roots[0]["id"]
    call(player,"/api/play",dict(op="customize",userId=key,revision=released["revision"],changes=[c]),400)
    print("equipment circles, club, rebalance, ownership OK")
    print("user isolation, ownership, persistence, travel and developer API OK")


root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    for src in root.glob("*.py"):
        shutil.copy(src, tmp)
    data = Path(tmp) / "data"
    data.mkdir()
    for name in ("characters", "items", "categories", "monsters", "skills"):
        shutil.copy(root / "data" / (name + ".json"), data)
    skills = json.loads((data / "skills.json").read_text(encoding="utf8"))
    heroes = json.loads((data / "characters.json").read_text(encoding="utf8"))
    gear = [dict(i,id=i["id"]+":c1",name=i["name"]+" (1서클)") for i in
            json.loads((data / "items.json").read_text(encoding="utf8")) if i["slot"] == "mainWeapon"]
    write("regions", dict(version=1, basicRest=dict(street="street", camp="camp", tent="tent"), rows=[
        dict(type="lodging", id="street", name="노숙", seconds=1, fatigue=20, cost=0),
        dict(type="lodging", id="camp", name="야영", seconds=1, fatigue=40, cost=0),
        dict(type="supply", id="tent", name="야영텐트"),
        dict(type="shop", id="store", hub="y", supply="tent", cost=0),
        dict(type="region", id="r", name="R"), dict(type="hub", id="x", region="r", name="X"),
        dict(type="hub", id="y", region="r", name="Y", kind="수도급"), dict(type="goods", id="goods", name="G"),
        dict(type="auction", id="auction", hub="y", name="Auction"),
        dict(type="training", id="gym", hub="y", name="Gym", seconds=60, cost=1, xp=100, premium=0, bonus=0, instructor=""),
        dict(type="gearShop", id="gear", name="Gear", hub="x"),
        dict(type="bank", id="bank", name="Bank", hub="x"),
        dict(type="office", id="office", hub="y", name="Office", tax=0, bill="", benefits="",
             secretary="", salary=0, passKey="", passCost=0),
        dict(type="market", id="market", hub="x", cost=1, goods="goods"),
        dict(type="transport", id="foot", cost=1, factor=1),
        dict(type="route", id="road", path=[[12,34]], seconds=1, hub="x", destination="y", transports=["foot"], enabled=True)]))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}"
    server = subprocess.Popen([sys.executable, "server.py"], cwd=tmp, env=dict(os.environ, PORT=str(port)),
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                call(client(), "/api/mode")
                break
            except urllib.error.URLError:
                time.sleep(.1)
        run()
    finally:
        server.terminate()
        server.wait()
