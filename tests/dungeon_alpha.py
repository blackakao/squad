"""HTTP scenarios for the isolated server fixture in user_alpha.py."""
def check(call, dev, a, b, x, y):
    def admin(op, **args):
        return call(dev, "/api/dungeon", dict(op=op, **args))

    m = call(dev, "/api/monsters")
    waves = [dict(id=str(i), description="", packs=[dict(id=m[i]["id"], count=i+1)]) for i in range(2)]
    d = dict(id="sample", name="test", limit=1, days=1, active=True, waves=waves)
    d["rewards"] = dict(xp=100, goods=[dict(id="goods", quantity=2, chance=100, kinds=["normal","boss"])])
    d, = admin("save", definition=d)
    d["waves"].reverse()
    d, = admin("save", definition=d)
    assert d["waves"][0]["order"] == 1 and d["waves"][0]["packs"][0]["count"] == 2
    call(dev, "/api/monsters", m[1:], 400, "PUT")
    call(a, "/api/dungeon", dict(op="list"), 403)

    def play(browser, user, action, error=None, **args):
        data = call(browser, "/api/play", dict(op="dungeon", userId=user["id"], revision=user["revision"],
                                               action=action, id=d["id"], **args), error)
        if data:
            user["revision"][1] = data["version"]
            return data["runs"][0]

    p, q = (u["characters"][0]["instanceId"] for u in (x,y))
    play(a, y, "list", 400)
    for party in ([], [q], [p,p]):
        play(a, x, "enter", 400, party=party)
    def balances(browser, account):
        state = call(browser, "/api/play", dict(op="sync", userId=account["id"]))["state"]
        return state["bag"].get("goods", 0), state["members"][account["characters"][0]["name"]]["xp"]

    stock, xp = balances(a, x)
    other_before = balances(b, y)
    first = play(a, x, "enter", party=[p])
    other = play(b, y, "enter", party=[q])
    assert first["id"] != other["id"]
    assert first["entryVitals"][p] == dict(hp=10000, mp=10000, st=10000)
    step = dict(attempt=first["id"], wave=1)
    result = dict(events=[dict(type="death", tick=10)], allies=[dict(name="hero", instanceId=p, hp=15.5, mp=0, st=2)], enemies=[dict(name="one"), dict(name="two")], result="승리")
    result["allies"][0]["contribution"] = dict(direct=dict(skillUsage={"attack": 2}), summon={}, total={}, groups=[])
    play(b, y, "result", 400, **step, **result)
    play(a, x, "next", 400, **step)
    assert play(a, x, "result", **step, **result)["status"] == "won"
    play(a, x, "result", 400, **step, **result)
    second = play(a, x, "next", **step)
    assert second["current"] == 2 and second["results"][0]["allies"] == result["allies"]
    assert play(a, x, "list")["results"][0]["events"] == result["events"]
    step["wave"] = 2
    result["enemies"].pop()
    end = play(a, x, "result", **step, **result)
    assert end["nextAt"]-end["clearedAt"] == 86400000 and end["cleared"] == [1,2]
    assert end["reward"] == dict(xp=100, goods={"goods": 2})
    play(a, x, "result", 400, **step, **result)
    assert play(a, x, "list")["reward"] == end["reward"]
    assert balances(a, x) == (stock+2, xp+152)
    assert end["growth"][0]["levels"] == 1 and end["progressXp"] == 52
    play(a, x, "enter", 400, party=[p])
    step.update(attempt=other["id"], wave=1)
    result["enemies"].append(dict(name="two"))
    result["result"] = "패배"
    assert play(b, y, "result", **step, **result)["status"] == "failed"
    play(b, y, "next", 400, **step)
    assert play(b, y, "enter", party=[q])["id"] != other["id"]
    assert balances(b, y) == other_before
    assert admin("delete", definition=d) == []
    assert play(b, y, "list")["definition"] == d
    print("dungeon CRUD, references, isolation, transitions and cooldown OK")
