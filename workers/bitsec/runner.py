"""Runs one Bitsec agent on a project directory and writes its report as JSON.

Usage: python runner.py <agent_file.py> <project_dir> <out.json>

The agent file must define agent_main(project_dir, inference_api), as in the Bitsec sandbox
(https://github.com/Bitsec-AI/sandbox). (verify) the exact signature and return value against the sandbox version
you run: this runner accepts a returned dict, or an agent_report.json the agent writes in the working directory.
"""

import importlib.util
import json
import os
import sys
from pathlib import Path


def main() -> None:
    agent_file, project_dir, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    spec = importlib.util.spec_from_file_location("bitsec_agent", agent_file)
    if spec is None or spec.loader is None:
        raise SystemExit(f"cannot load agent {agent_file}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    inference_api = os.environ.get("BITSEC_INFERENCE_API") or None
    result = module.agent_main(project_dir, inference_api)
    if isinstance(result, dict) and "vulnerabilities" in result:
        out.write_text(json.dumps(result), encoding="utf-8")
        return
    written = Path("agent_report.json")
    if written.exists() and written.resolve() != out.resolve():
        out.write_text(written.read_text(encoding="utf-8"), encoding="utf-8")
    if not out.exists():
        raise SystemExit("agent returned no report")


if __name__ == "__main__":
    main()
