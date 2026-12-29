"""Run from project root: python tests/navigation_phase2.py. Writes only to a disposable server."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

root=Path(__file__).resolve().parents[1]

def snapshot():
    files=[root/'data/regions.json',root/'data/world-navigation.json',root/'data/region-progress.json',*(root/'data/users').glob('*.json')]
    return {p:hashlib.sha256(p.read_bytes()).digest() for p in files if p.exists()}

def exercise(url,data):
    version=None
    def call(op,value=None,reject=False,**kwargs):
        nonlocal version
        body=json.dumps(dict(op=op,value=value,version=version,**kwargs)).encode()
        try:
            with urllib.request.urlopen(url+'/api/world-navigation',body,timeout=45) as response:
                result=json.load(response)
        except urllib.error.HTTPError as exc:
            if reject and exc.code==400:return
            raise RuntimeError(exc.read().decode()) from exc
        assert not reject
        version=result.get("version",version)
        return result
    state=call("read")
    before=snapshot()
    original=(data/'world-navigation.json').read_bytes()
    a,b="JUS-034","JUS-040"
    def search(a,b,**args):
        return call("search",a=a,b=b,**dict({"review":True},**args))
    assert "error" in search(a,b,review=False)
    adjacent=search(a,b)
    assert len(adjacent["legs"])==1
    long=search(a,"JUS-022")
    assert len(long["legs"])>3 and long["legs"][-1]["kind"]=="해상항로"
    underground=search("IRON-012","IRON-020")
    assert underground["legs"][0]["kind"]=="지하통로"
    reverse=search("JUS-022",a)
    assert reverse["legs"][0]["points"]==long["legs"][-1]["points"][::-1]
    assert search(a,"JUS-022",strategy="지정 경로",ids=long["ids"])["path"]==long["path"]
    assert "error" in search(a,b,strategy="지정 경로",ids=long["ids"][::-1])
    assert "error" in search("NAV-001","NAV-007")
    assert "path" in search("NAV-001","NAV-007",conditions=["릴마리온 보급 허가"])
    assert "error" in search("JUS-019","JUS-022",strategy="지정 경로",ids=[
        next(e["id"] for e in state["data"]["routes"] if e["a"]=="JUS-019" and e["b"]=="JUS-022")])
    draft=dict(id="",a=a,b=b,kind="고속도로",speed=3,risk=0,fee=0,condition="",modes=[],via=[],
               overrides=[],review=True,open=True,both=True)
    call("preview",dict(draft,b=a),reject=True)
    call("preview",dict(draft,b="JUS-022"),reject=True)
    call("route",dict(draft,b="JUS-022"),reject=True)
    draft["via"]=call("preview",draft)["via"]
    sea=dict(draft,via=[],a="1d63cdd45f504285a9dbfedd9f02ea55",b="JUS-022",kind="해상항로")
    assert call("preview",sea)["via"]
    assert draft["via"] and (data/'world-navigation.json').read_bytes()==original
    result=call("route",draft)
    routes=result["data"]["routes"]
    road=routes[-1]
    assert road["source"]=="manual" and road["review"]
    assert len([e for e in routes if {e["a"],e["b"]}=={a,b}])==2
    call("route",draft,reject=True)
    fast=search(a,b)
    short=search(a,b,strategy="최단거리")
    assert fast["seconds"]<short["seconds"] and short["distance"]<fast["distance"]
    print("time vs distance",fast["seconds"],fast["distance"],short["seconds"],short["distance"])
    definition=result["data"]["routeTypes"]["고속도로"]
    call("routeTypes",dict(definition,id="고속도로",speed=4,fee=7,risk=80))
    assert search(a,b)["fee"]==7 and search(a,b)["seconds"]<fast["seconds"]
    assert search(a,b,strategy="안전우선")["ids"]==adjacent["ids"]
    changed=call("route",dict(road,fee=11,overrides=["fee"],both=False))["data"]["routes"][-1]
    assert search(a,b)["fee"]==11 and "error" in search(b,a,strategy="지정 경로",ids=[road["id"]])
    assert changed in call("detour")["data"]["routes"]
    call("routeTypes",dict(definition,id="",name="시험 전용 노선",speed=1.25))
    assert any(v["name"]=="시험 전용 노선" for v in call("read")["data"]["routeTypes"].values())
    call("route",dict(changed,open=False))
    assert search(a,b)["ids"]==adjacent["ids"]
    assert road["id"] not in call("delete",{"id":road["id"]})["info"]
    call("delete",{"id":adjacent["ids"][0]})
    regen=call("generate")["data"]
    assert sorted([a,b]) in regen["excludedPairs"]
    assert not any({e["a"],e["b"]}=={a,b} for e in regen["routes"])
    call("allowPair",[a,b])
    hub=dict(id=a,type="야영지",add=["hunt"],remove=["inn"])
    assert call("profile",hub)["profiles"][a]["features"]==["hunt"]
    assert "inn" not in call("profile",dict(hub,type="수도"))["profiles"][a]["features"]
    catalog=call("hubTypes",dict(id="",name="임시 초소",active=True,description="",icon="▲",features=["market"]))
    key=next(k for k,v in catalog["data"]["hubTypes"].items() if v["name"]=="임시 초소")
    call("profile",dict(hub,type=key))
    assert call("read")["profiles"][a]["features"]==["hunt","market"]
    call("hubTypes",dict(id=key,name="비활성 초소",active=False,description="",icon="▲",features=[]))
    call("profile",dict(hub,id=b,type=key),reject=True)
    assert before==snapshot() and not (data/'users').exists()
    print("network API OK:",len(long["legs"]),"legs, sea, tunnel, CRUD, exclusions, permissions, inheritance, isolation")

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp:
        target=Path(tmp)
        for p in root.glob("*.py"):shutil.copy(p,target)
        data=target/'data';data.mkdir()
        assets=target/'assets/world3d';assets.mkdir(parents=True)
        for n in ("world-grid","world-navigation","regions"):shutil.copy(root/'data'/(n+'.json'),data)
        for n in ("terrain","settlements"):shutil.copy(root/'assets/world3d'/(n+'.json'),assets)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
        url=f"http://127.0.0.1:{port}"
        server=subprocess.Popen([sys.executable,"server.py"],cwd=target,env=dict(os.environ,PORT=str(port)),
                                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            for _ in range(50):
                try:
                    with urllib.request.urlopen(url+'/api/mode'):break
                except urllib.error.URLError:time.sleep(.1)
            exercise(url,data)
        finally:
            server.terminate();server.wait()
