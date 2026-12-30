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


def client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))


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
        user["state"]["gold"] = 10
        user["state"]["members"][hero["name"]] = dict(hp=10000, mp=10000, fatigue=100, xp=0)
        user["owned"][hero["name"]] = dict(instanceId=user["id"], equipmentSets=[],
                                           activeEquipmentSet=0, attributes=hero["attributes"])
        write("users/" + user["id"], user)
        created.append(user)
        call(dev, "/api/users", dict(op="create", name=name, status="active", hub="x"), 400)
        secret = call(browser, "/api/users", dict(op="test", id=user["id"]))["secret"]
    first, second = [u["id"] for u in created]
    assert first != second

    def sync(browser, key):
        return call(browser, "/api/play", dict(op="sync", userId=key))

    x, y = sync(a, first), sync(b, second)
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
    saved = call(a, "/api/play", dict(cmd, op="customize", changes=[change]))
    call(a, "/api/play", dict(deposit, revision=saved["revision"]), 400)
    buy = dict(cmd, op="buy", id="market", revision=saved["revision"])
    call(a, "/api/play", dict(buy, userId=second), 400)
    bought = call(a, "/api/play", buy)
    call(a, "/api/play", buy, 400)
    moved = call(a, "/api/play", dict(cmd, op="travel", id="road", via="foot", revision=bought["revision"]))
    assert moved["state"]["travel"]["destination"] == "y"
    assert sync(b, second)["state"] == y["state"]
    time.sleep(1.1)
    result = sync(a, first)
    assert result["state"]["hub"] == "y" and result["state"]["bag"] == {"goods":1}
    assert result["characters"][0]["attributes"]["str"] == 10
    assert result["characters"][0]["equipment"]["mainWeapon"] == gear[0]["id"]
    declare = dict(userId=first, revision=result["revision"], op="civic", id="office", service="declare")
    call(a, "/api/play", dict(declare, item=gear[1]["id"]), 400)
    call(a, "/api/play", dict(declare, item=gear[0]["id"]))
    assert sync(a, first)["state"]["civic"]["r"]["declared"] == [gear[0]["id"]]
    assert "civic" not in sync(b, second)["state"]
    assert sync(b, second)["characters"] == y["characters"]
    import dungeon_alpha
    dungeon_alpha.check(call, dev, a, b, sync(a, first), sync(b, second))
    call(b, "/api/leave", dict(secret="wrong"), 403)
    call(b, "/api/leave", dict(secret=secret))
    assert len(call(b, "/api/users", dict(op="list"))["users"]) == 2
    random_user = call(dev, "/api/users", dict(op="random"))
    assert random_user["name"] == random_user["guild"] and random_user["id"] not in (first, second)
    assert len(random_user["name"]) == 6 and all("가" <= c <= "힣" for c in random_user["name"])
    state = random_user["state"]
    assert state["hub"] in ("x", "y") and 100 <= state["gold"] <= 10000
    assert 1 <= len(random_user["owned"]) <= 5 and state["members"].keys() == random_user["owned"].keys()
    random_user.update(guild="legacy", guildId="old-id")
    write("users/" + random_user["id"], random_user)
    edited = call(dev, "/api/users", dict(op="edit", id=random_user["id"], version=state["version"],
                                         name="renamed", status="active"))
    assert edited["name"] == edited["guild"] == "renamed" and edited["guildId"] == "old-id"
    assert edited["owned"] == random_user["owned"]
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
    print("user isolation, ownership, persistence, travel and developer API OK")


root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    for src in root.glob("*.py"):
        shutil.copy(src, tmp)
    data = Path(tmp) / "data"
    data.mkdir()
    for name in ("characters", "items", "categories", "monsters"):
        shutil.copy(root / "data" / (name + ".json"), data)
    heroes = json.loads((data / "characters.json").read_text(encoding="utf8"))
    gear = [i for i in json.loads((data / "items.json").read_text(encoding="utf8")) if i["slot"] == "mainWeapon"]
    write("regions", dict(version=1, rows=[
        dict(type="region", id="r", name="R"), dict(type="hub", id="x", region="r", name="X"),
        dict(type="hub", id="y", region="r", name="Y", kind="수도급"), dict(type="goods", id="goods", name="G"),
        dict(type="bank", id="bank", name="Bank", hub="x"),
        dict(type="office", id="office", hub="y", name="Office", tax=0, bill="", benefits="",
             secretary="", salary=0, passKey="", passCost=0),
        dict(type="market", id="market", hub="x", cost=1, goods="goods"),
        dict(type="transport", id="foot", cost=1, factor=1),
        dict(type="route", id="road", seconds=1, hub="x", destination="y", transports=["foot"], enabled=True)]))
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
