"""Map dungeon placement API; disposable Python server and catalog."""
import json, os, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path
from urllib import request, error
from http.cookiejar import CookieJar

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    target = Path(tmp)
    for p in root.glob("*.py"):
        shutil.copy(p, target)
    for name in ("data/world-grid.json", "data/world-navigation.json", "data/regions.json",
                 "data/dungeons.json", "assets/world3d/terrain.json", "assets/world3d/settlements.json"):
        (target/name).parent.mkdir(exist_ok=True, parents=True)
        shutil.copy(root/name, target/name)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}/api/"
    client = request.build_opener(request.HTTPCookieProcessor(CookieJar()))
    server = subprocess.Popen([sys.executable, "server.py"], cwd=target,
                              env=dict(os.environ, PORT=str(port)), stdout=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                client.open(base+"mode").close()
                break
            except error.URLError:
                time.sleep(.1)

        def call(op, value=None, version=None, reject=False):
            payload = json.dumps(dict(op=op, value=value, version=version)).encode()
            try:
                with client.open(base+"world-navigation", payload, timeout=40) as response:
                    result = json.load(response)
            except error.HTTPError as exc:
                if reject and exc.code == 400:
                    return
                raise RuntimeError(exc.read().decode()) from exc
            assert not reject
            return result

        old = call("read")
        version = old["version"]
        v = dict(dungeon="orc-den", point=[990.5,344.5])
        call("dungeonPreview", dict(v,point=[1,1]), version, True)
        call("dungeonPlace", dict(v,dungeon="missing"), version, True)
        preview = call("dungeonPreview", v, version)
        assert preview["hub"] == "JUS-034" and preview["via"]
        result = call("dungeonPlace", v, version)
        call("dungeonPlace", v, version, True)
        saved = call("read")["data"]
        assert saved["routes"] == old["data"]["routes"]
        site = saved["dungeonSites"][-1]
        assert site == dict(preview,id=site["id"])
        moved = call("dungeonPlace", dict(v,id=site["id"],point=[990.6,344.5]),result["version"])
        assert moved["sites"][-1]["id"] == site["id"]
        removed = call("dungeonRemove", site, moved["version"])
        assert removed["sites"] == old["data"].get("dungeonSites",[])
        climb=dict(kind="암벽 등반",auto=True,seconds=90,risk=20,gear="등반 장비")
        summit=dict(dungeon="dungeon_jushin_sky_altar",point=[949.806,350.343],entrances=[climb])
        version=removed["version"]
        call("dungeonPreview",dict(summit,entrances=[dict(climb,kind="일반 진입")]),version,True)
        call("dungeonPreview",dict(summit,entrances=[dict(climb,auto=False,entry=[1,1])]),version,True)
        summit["entrances"].append(dict(climb,kind="등산로",auto=False,entry=[949.5,349.5]))
        result=call("dungeonPlace",summit,version)
        site=call("read")["data"]["dungeonSites"][-1]
        assert site["point"]==summit["point"] and site["terrain"]=="절벽"
        first,second=site["entrances"]
        assert first["hub"]=="JUS-037" and first["entry"]==[948.5,351.5]
        assert first["specialDistance"]>0 and first["gear"]=="등반 장비" and first["seconds"]==90
        assert second["entry"]==[949.5,349.5] and second["via"]
        unlinked=call("dungeonPlace",dict(site,entrances=[]),result["version"])
        assert unlinked["sites"][-1]["entrances"]==[]
        print("OK: summit, auto and manual entrances, blocked direct path, unlinked site")
        print("OK: catalog, sea rejection, A*, placement, conflict, reload, move, removal, routes unchanged")
    finally:
        server.terminate()
        server.wait()
