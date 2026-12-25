"""Stand-in agent for testing the worker without the Bitsec sandbox or an inference key."""

from pathlib import Path


def agent_main(project_dir, inference_api=None):
    vulns = []
    for path in Path(project_dir).rglob("*.sol"):
        for i, line in enumerate(path.read_text().splitlines(), 1):
            if "tx.origin" in line:
                vulns.append({
                    "title": "tx.origin used for authorization",
                    "description": "Phishing contracts can pass this check.",
                    "vulnerability_type": "access-control",
                    "severity": "high",
                    "confidence": 0.9,
                    "location": f"line {i}",
                    "file": str(path.relative_to(project_dir)),
                })
    return {"project": "test", "files_analyzed": 1, "total_vulnerabilities": len(vulns), "vulnerabilities": vulns}
