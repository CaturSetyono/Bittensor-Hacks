"""HTTP worker that runs a Bitsec (SN60) agent on submitted Solidity files.

POST /scans        {"name": str, "files": [{"path": str, "content": str}]}  ->  {"id": str}
GET  /scans/{id}   ->  {"status": "running" | "done" | "failed", "report"?: {...}, "error"?: str}
GET  /health       ->  {"ok": true}

Standard library only. Each job runs runner.py in a subprocess with a timeout, so a failing agent cannot take the
worker down. See README.md for the environment variables.
"""

import hmac
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TOKEN = os.environ.get("VIBIT_BITSEC_WORKER_TOKEN", "")
AGENT_FILE = os.environ.get("BITSEC_AGENT_FILE", "")
TIMEOUT_S = int(os.environ.get("BITSEC_TIMEOUT_S", "1800"))
MAX_JOBS = int(os.environ.get("BITSEC_MAX_JOBS", "2"))
MAX_BODY = 400_000
HERE = Path(__file__).resolve().parent

jobs: dict[str, dict] = {}
lock = threading.Lock()
slots = threading.Semaphore(MAX_JOBS)
SAFE_PATH = re.compile(r"^[A-Za-z0-9_./-]{1,200}$")


def safe_rel(p: str) -> Path:
    if not SAFE_PATH.match(p) or p.startswith("/") or ".." in Path(p).parts:
        raise ValueError(f"unsafe path: {p!r}")
    return Path(p)


def run_job(job_id: str, files: list[dict]) -> None:
    with slots:
        workdir = Path(tempfile.mkdtemp(prefix="bitsec-"))
        try:
            project = workdir / "project"
            for f in files:
                target = project / safe_rel(f["path"])
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(f["content"], encoding="utf-8")
            out = workdir / "agent_report.json"
            proc = subprocess.run(
                [sys.executable, "-I", str(HERE / "runner.py"), AGENT_FILE, str(project), str(out)],
                capture_output=True,
                text=True,
                timeout=TIMEOUT_S,
                cwd=workdir,
            )
            if proc.returncode != 0 or not out.exists():
                tail = (proc.stderr or proc.stdout or "").strip().splitlines()[-3:]
                raise RuntimeError("agent failed: " + " | ".join(tail)[:300])
            report = json.loads(out.read_text(encoding="utf-8"))
            if not isinstance(report.get("vulnerabilities"), list):
                raise RuntimeError("agent report has no vulnerabilities list")
            result = {"status": "done", "report": report}
        except subprocess.TimeoutExpired:
            result = {"status": "failed", "error": f"agent timed out after {TIMEOUT_S} s"}
        except Exception as e:  # noqa: BLE001 - every failure becomes a job error
            result = {"status": "failed", "error": str(e)[:300]}
        finally:
            shutil.rmtree(workdir, ignore_errors=True)
        with lock:
            jobs[job_id] = result


class Handler(BaseHTTPRequestHandler):
    def send(self, code: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def authorized(self) -> bool:
        if not TOKEN:
            return True
        got = self.headers.get("authorization", "")
        return hmac.compare_digest(got, f"Bearer {TOKEN}")

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/health":
            return self.send(200, {"ok": True, "agent": bool(AGENT_FILE)})
        if not self.authorized():
            return self.send(401, {"error": "unauthorized"})
        m = re.fullmatch(r"/scans/([0-9a-f-]{36})", self.path)
        if not m:
            return self.send(404, {"error": "not found"})
        with lock:
            job = jobs.get(m.group(1))
        return self.send(200, job) if job else self.send(404, {"error": "no such job"})

    def do_POST(self) -> None:  # noqa: N802
        if not self.authorized():
            return self.send(401, {"error": "unauthorized"})
        if self.path != "/scans":
            return self.send(404, {"error": "not found"})
        length = int(self.headers.get("content-length", "0"))
        if length <= 0 or length > MAX_BODY:
            return self.send(413, {"error": "body too large or empty"})
        try:
            body = json.loads(self.rfile.read(length))
            files = body["files"]
            if not isinstance(files, list) or not 1 <= len(files) <= 20:
                raise ValueError("files must be a list of 1 to 20 items")
            for f in files:
                safe_rel(str(f["path"]))
                if not isinstance(f["content"], str):
                    raise ValueError("content must be a string")
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as e:
            return self.send(400, {"error": str(e)[:200]})
        if not AGENT_FILE:
            return self.send(503, {"error": "BITSEC_AGENT_FILE is not set"})
        job_id = str(uuid.uuid4())
        with lock:
            jobs[job_id] = {"status": "running"}
        threading.Thread(target=run_job, args=(job_id, files), daemon=True).start()
        return self.send(202, {"id": job_id})

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s %s\n" % (self.command, self.path))


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"bitsec worker on :{port}, agent={AGENT_FILE or 'unset'}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
