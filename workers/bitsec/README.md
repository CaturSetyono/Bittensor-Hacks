# Bitsec worker

A small HTTP service that runs a [Bitsec](https://github.com/Bitsec-AI/sandbox) (SN60) agent on Solidity files submitted by vibit. It lives outside the Next.js app because an agent can run for up to 30 minutes and needs Python. The service uses the Python standard library only.

| Endpoint | Purpose |
|---|---|
| `POST /scans` `{name, files:[{path, content}]}` | Starts a job, returns `202 {id}` |
| `GET /scans/{id}` | `{status: running \| done \| failed, report?, error?}`; `report` is the agent's `agent_report.json` |
| `GET /health` | Liveness |

## Environment

| Variable | Meaning |
|---|---|
| `BITSEC_AGENT_FILE` | Path to the agent's Python file, which defines `agent_main(project_dir, inference_api)` |
| `BITSEC_INFERENCE_API` | Passed to the agent as `inference_api` (verify against the sandbox version you run) |
| `INFERENCE_API_KEY` | Read by the agent itself (Chutes or OpenRouter key) |
| `VIBIT_BITSEC_WORKER_TOKEN` | Bearer token vibit must send; set the same value in the web app |
| `BITSEC_TIMEOUT_S` | Per-job timeout, default 1800 |
| `BITSEC_MAX_JOBS` | Jobs run at the same time, default 2 |
| `PORT` | Default 8080 |

Jobs are kept in memory, so a restart forgets them.

## Run

```sh
python -I test_worker.py                       # self-test with fake_agent.py
BITSEC_AGENT_FILE=/path/to/agent.py VIBIT_BITSEC_WORKER_TOKEN=... python -I worker.py
```

Then set `VIBIT_DATA=live`, `VIBIT_BITSEC_WORKER_URL=http://host:8080` and `VIBIT_BITSEC_WORKER_TOKEN` in `apps/web/.env.local`.

The agent's code runs with the worker's permissions. Run the worker in a container or a VM, and only with agents you have read.
