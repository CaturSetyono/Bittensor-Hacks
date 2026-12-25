// Contract scans: Bitsec (SN60) through the worker when it is configured, otherwise the offline heuristic.
// Either way the findings get a plain-language summary from Chutes (SN64), or a template in mock mode.
import { newId, store } from "../store";
import { bitsecAvailable, jobStatus, submitScan, toFindings } from "../subnets/bitsec";
import { recordCall, sha256 } from "../subnets/call";
import { complete } from "../subnets/chutes";
import type { Finding, ScanReport } from "../subnets/types";
import { heuristicScan, sortFindings, type SourceFile } from "./heuristic";

export const MAX_SOURCE_BYTES = 200_000;

export class ScanInputError extends Error {}

export function validateFiles(files: unknown): SourceFile[] {
  if (!Array.isArray(files) || files.length === 0) throw new ScanInputError("Add at least one Solidity file.");
  if (files.length > 20) throw new ScanInputError("At most 20 files per scan.");
  let total = 0;
  return files.map((f, i) => {
    const path = typeof f?.path === "string" && f.path.trim() ? f.path.trim().slice(0, 200) : `Contract${i + 1}.sol`;
    if (typeof f?.content !== "string" || !f.content.trim()) throw new ScanInputError(`${path} is empty.`);
    total += f.content.length;
    if (total > MAX_SOURCE_BYTES) throw new ScanInputError(`Source is larger than ${MAX_SOURCE_BYTES / 1000} kB.`);
    return { path, content: f.content };
  });
}

function templateSummary(findings: Finding[]): string {
  if (!findings.length) return "No issues matched. That does not prove the contract is safe: it means none of the checks fired.";
  const counts = findings.reduce<Record<string, number>>((m, f) => ((m[f.severity] = (m[f.severity] ?? 0) + 1), m), {});
  const order = ["critical", "high", "medium", "low", "info"].filter((s) => counts[s]);
  const top = findings[0];
  return `${findings.length} finding${findings.length > 1 ? "s" : ""} (${order.map((s) => `${counts[s]} ${s}`).join(", ")}). The most serious is "${top.title}" in ${top.file}${top.line ? ` line ${top.line}` : ""}: ${top.recommendation}`;
}

async function summarize(report: ScanReport): Promise<void> {
  const findings = report.findings.slice(0, 15).map((f) => `- [${f.severity}] ${f.title} (${f.file}${f.line ? `:${f.line}` : ""}): ${f.description}`);
  const { data, call } = await complete(
    "scan_summary",
    [
      { role: "system", content: "You explain smart contract audit findings to non-auditors. Be concrete and brief (under 120 words). Do not invent findings. Say clearly that this is not a full audit." },
      { role: "user", content: `Contract: ${report.name}\nFindings:\n${findings.join("\n") || "(none)"}` },
    ],
    () => templateSummary(report.findings),
    300,
  ).catch(() => ({ data: { text: templateSummary(report.findings) }, call: null }));
  report.summary = data.text;
  if (call) report.callIds.push(call.id);
}

export async function createScan(name: string, files: SourceFile[]): Promise<ScanReport> {
  const report: ScanReport = {
    id: newId("scan"),
    name: name.trim().slice(0, 120) || files[0].path,
    sourceHash: sha256(files),
    status: "queued",
    engine: bitsecAvailable() ? "bitsec" : "heuristic",
    createdAt: new Date().toISOString(),
    finishedAt: null,
    findings: [],
    summary: null,
    callIds: [],
  };

  if (report.engine === "bitsec") {
    try {
      const { data, call } = await submitScan(report.name, files);
      report.callIds.push(call.id);
      report.status = "running";
      report.jobId = data.jobId;
    } catch (e) {
      report.status = "failed";
      report.error = e instanceof Error ? e.message : String(e);
    }
    await store.saveScan(report);
    return report;
  }

  const { data, call } = await recordCall(
    { subnet: "bitsec", operation: "heuristic_scan", endpoint: "local:heuristic", input: { files }, source: "mock" },
    async () => sortFindings(heuristicScan(files)),
  );
  report.callIds.push(call.id);
  report.findings = data;
  report.status = "done";
  report.finishedAt = new Date().toISOString();
  await summarize(report);
  await store.saveScan(report);
  return report;
}

/** For a running Bitsec job: ask the worker once and update the stored report. */
export async function refreshScan(id: string): Promise<ScanReport | null> {
  const report = await store.scan(id);
  if (!report || report.status !== "running" || !report.jobId) return report;
  try {
    const { data, call } = await jobStatus(report.jobId);
    report.callIds.push(call.id);
    if (data.status === "done" && data.report) {
      report.findings = sortFindings(toFindings(data.report));
      report.status = "done";
      report.finishedAt = new Date().toISOString();
      await summarize(report);
    } else if (data.status === "failed") {
      report.status = "failed";
      report.error = data.error ?? "The Bitsec worker reported a failure";
      report.finishedAt = new Date().toISOString();
    }
  } catch (e) {
    report.error = e instanceof Error ? e.message : String(e);
  }
  await store.saveScan(report);
  return report;
}

/** Findings that appear in `next` but not in `prev`, the ones gone, and the ones kept (matched by title and file). */
export function diffScans(prev: Finding[], next: Finding[]) {
  const key = (f: Finding) => `${f.title}|${f.file}`;
  const before = new Set(prev.map(key));
  const after = new Set(next.map(key));
  return {
    added: next.filter((f) => !before.has(key(f))),
    fixed: prev.filter((f) => !after.has(key(f))),
    unchanged: next.filter((f) => before.has(key(f))),
  };
}
