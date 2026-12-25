"""python -I test_worker.py : starts the worker with the fake agent and runs one scan."""

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = "18931"
env = {**os.environ, "PORT": PORT, "BITSEC_AGENT_FILE": str(HERE / "fake_agent.py"), "VIBIT_BITSEC_WORKER_TOKEN": "t"}
proc = subprocess.Popen([sys.executable, "-I", str(HERE / "worker.py")], env=env)


def call(method, path, body=None, token="t"):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", method=method, data=json.dumps(body).encode() if body else None)
    req.add_header("content-type", "application/json")
    if token:
        req.add_header("authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


try:
    for _ in range(50):
        try:
            if call("GET", "/health")[0] == 200:
                break
        except OSError:
            time.sleep(0.1)
    assert call("POST", "/scans", {"files": []}, token="bad")[0] == 401
    assert call("POST", "/scans", {"files": [{"path": "../x.sol", "content": ""}]})[0] == 400
    code, body = call("POST", "/scans", {"name": "t", "files": [{"path": "src/A.sol", "content": "contract A {\n function f() public { require(tx.origin == msg.sender); }\n}"}]})
    assert code == 202, (code, body)
    job = body["id"]
    for _ in range(100):
        code, status = call("GET", f"/scans/{job}")
        if status["status"] != "running":
            break
        time.sleep(0.1)
    assert status["status"] == "done", status
    v = status["report"]["vulnerabilities"]
    assert len(v) == 1 and v[0]["file"] == "src/A.sol" and v[0]["location"] == "line 2", v
    print("bitsec worker ok")
finally:
    proc.terminate()
