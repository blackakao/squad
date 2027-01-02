"""Exercise history deletion with a temporary server and synthetic runs only."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener


def call(body=None, rejected=None):
    request = Request(url + ("mode" if body is None else "ai-play"),
                      None if body is None else json.dumps(body).encode(),
                      {"Content-Type": "application/json"})
    try:
        with client.open(request, timeout=5) as response:
            assert rejected is None
            return json.load(response)
    except HTTPError as exc:
        assert exc.code == rejected, exc.read()


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    for source in Path(__file__).resolve().parents[1].glob("*.py"):
        shutil.copyfile(source, root / source.name)
    base = root / "data/users/ai"
    ids = [f"20270101-000000-{i:06}" for i in range(4)]
    for key, status in zip(ids, ["완료", "중단", "오류: test", "실행 중"]):
        (base / key / "data/users").mkdir(parents=True)
        (base / key / "status.json").write_text(json.dumps(dict(id=key, status=status)))
    protected = base.parent / "real.json"
    protected.write_text("untouched")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}/api/"
    client = build_opener(HTTPCookieProcessor())
    server = subprocess.Popen([sys.executable, "server.py"], cwd=root, env=dict(os.environ, PORT=str(port)))
    try:
        for _ in range(100):
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=.1):
                    break
            except OSError:
                time.sleep(.05)
        call(dict(op="clear", ids=ids[:1]), 403)
        call()
        runs = call(dict(op="list"))
        assert {r["id"] for r in runs if r["canClear"]} == set(ids[:3])
        for bad in [[], ["../real.json"], ids, [ids[0], ids[0]]]:
            call(dict(op="clear", ids=bad), 400)
        assert call(dict(op="clear", ids=ids[:1])) == {"removed": 1}
        assert call(dict(op="clear", ids=ids[1:3])) == {"removed": 2}
        assert list(base.iterdir()) == [base / ids[3]]
        assert protected.read_text() == "untouched"
        print("AI history checks passed")
    finally:
        server.terminate()
        server.wait()
