// SN60 Bitsec: Solidity vulnerability agents. The open-source sandbox (https://github.com/Bitsec-AI/sandbox) needs
// Docker and Python, so it runs in a separate worker (workers/bitsec). This adapter talks to that worker:
//   POST {VIBIT_BITSEC_WORKER_URL}/scans  {name, files:[{path, content}]}  ->  {id}
//   GET  {VIBIT_BITSEC_WORKER_URL}/scans/{id}  ->  {status, report?, error?}
// The report is the sandbox's agent_report.json.
import { getJson, recordCall } from "./call";
import { isLive } from "./registry";
import type { Finding, Result, ScanStatus, Severity } from "./types";

const worker = () => (process.env.VIBIT_BITSEC_WORKER_URL ?? "").replace(/\/$/, "");
const auth = (): Record<string, string> => (process.env.VIBIT_BITSEC_WORKER_TOKEN ? { Authorization: `Bearer ${process.env.VIBIT_BITSEC_WORKER_TOKEN}` } : {});

export const bitsecAvailable = () => isLive("bitsec") && Boolean(worker());

export type BitsecVulnerability = {
  title: string;
  description: string;
  vulnerability_type: string;
  severity: string;
  confidence: number;
  location: string;
  file: string;
  id?: string;
};
export type BitsecReport = { project?: string; files_analyzed?: number; total_vulnerabilities?: number; vulnerabilities: BitsecVulnerability[] };
export type WorkerJob = { status: ScanStatus; report?: BitsecReport; error?: string };

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "info"];

export function toFindings(report: BitsecReport): Finding[] {
  return (report.vulnerabilities ?? []).map((v, i) => {
    const severity = (SEVERITIES as string[]).includes(v.severity?.toLowerCase()) ? (v.severity.toLowerCase() as Severity) : "medium";
    const line = Number(/(\d+)/.exec(v.location ?? "")?.[1]);
    return {
      id: v.id ?? `bitsec-${i}`,
      title: v.title,
      severity,
      description: `${v.description}${v.vulnerability_type ? ` (type: ${v.vulnerability_type}` : ""}${Number.isFinite(v.confidence) ? `, confidence ${Math.round(v.confidence * 100)}%` : ""}${v.vulnerability_type ? ")" : ""}`,
      file: v.file,
      line: Number.isFinite(line) ? line : null,
      recommendation: v.location ? `Review ${v.location}.` : "Review the reported location.",
    };
  });
}

export async function submitScan(name: string, files: { path: string; content: string }[]): Promise<Result<{ jobId: string }>> {
  const endpoint = `${worker()}/scans`;
  return recordCall({ subnet: "bitsec", operation: "submit_scan", endpoint, input: { name, files }, source: "live", retry: false }, async () => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", ...auth() },
      body: JSON.stringify({ name, files }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from the Bitsec worker`);
    const body = (await res.json()) as { id: string };
    if (!body.id) throw new Error("The Bitsec worker returned no job id");
    return { jobId: body.id };
  });
}

export async function jobStatus(jobId: string): Promise<Result<WorkerJob>> {
  const endpoint = `${worker()}/scans/${encodeURIComponent(jobId)}`;
  return recordCall({ subnet: "bitsec", operation: "scan_status", endpoint, input: { jobId }, source: "live" }, () => getJson<WorkerJob>(endpoint, { headers: auth() }));
}
