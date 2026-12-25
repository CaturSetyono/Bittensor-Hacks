import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Loading } from "@/components/loading";
import { WatchButton } from "@/components/watch-button";
import { Body, CallList, Empty, ErrorNote, PageHead, Panel, SeverityPill, Stat } from "@/components/ui";
import { securityScore } from "@/lib/risk/score";
import { diffScans, refreshScan } from "@/lib/security/scan";
import { store } from "@/lib/store";
import type { CallRecord } from "@/lib/subnets/types";

export default function ScanPage(props: PageProps<"/security/[id]">) {
  return (
    <Suspense fallback={<Loading rows={3} />}>
      <ScanContent params={props.params} />
    </Suspense>
  );
}

async function ScanContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const scan = await refreshScan(id);
  if (!scan) notFound();
  const sec = scan.status === "done" ? securityScore(scan.findings) : null;
  const previous = (await store.scans(200)).find((s) => s.id !== scan.id && s.name === scan.name && s.status === "done" && s.createdAt < scan.createdAt);
  const diff = previous && scan.status === "done" ? diffScans(previous.findings, scan.findings) : null;
  const calls = (await Promise.all(scan.callIds.map((c) => store.call(c)))).filter((c): c is CallRecord => Boolean(c));

  return (
    <>
      <PageHead title={scan.name} crumbs={["Security", scan.id]} sub={scan.engine === "bitsec" ? "Audited by a Bitsec (SN60) agent." : "Checked with offline heuristic rules. This is not a Bitsec subnet result."}>
        <WatchButton kind="contract" target={scan.id} />
        <Link href={`/brief/${scan.id}`} className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-fg">
          Risk Brief
        </Link>
      </PageHead>
      {scan.status === "running" && <AutoRefresh everyMs={5000} />}
      <Body>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Status" value={<span className="capitalize">{scan.status}</span>} tone={scan.status === "failed" ? "bad" : scan.status === "done" ? "ok" : "warn"} />
          <Stat label="Security score" value={sec ? `${sec.score}/100` : "—"} tone={sec ? (sec.score < 60 ? "bad" : sec.score < 85 ? "warn" : "ok") : undefined} hint="100 minus 40 per critical, 20 per high, 8 per medium, 3 per low" />
          <Stat label="Critical + high" value={sec ? sec.counts.critical + sec.counts.high : "—"} tone={sec && sec.counts.critical + sec.counts.high > 0 ? "bad" : undefined} />
          <Stat label="Medium + low" value={sec ? sec.counts.medium + sec.counts.low : "—"} />
          <Stat label="Source hash" value={<span className="font-code text-xs">{scan.sourceHash.slice(7, 19)}…</span>} hint={scan.sourceHash} />
        </div>

        {scan.error && <ErrorNote>{scan.error}</ErrorNote>}
        {scan.status === "running" && <p className="text-sm text-muted">The Bitsec agent is still working. This page checks again every 5 seconds.</p>}

        {scan.summary && (
          <Panel title="Summary" sub="AI summary. Read the findings below for the details; this is not a full audit.">
            <p className="px-4 py-3 text-sm leading-6">{scan.summary}</p>
          </Panel>
        )}

        {diff && (
          <Panel title={`Compared with the previous scan of "${scan.name}"`} sub={previous!.createdAt.slice(0, 16).replace("T", " ")}>
            <div className="grid grid-cols-3 gap-3 p-4">
              <Stat label="New" value={diff.added.length} tone={diff.added.length ? "bad" : undefined} />
              <Stat label="Fixed" value={diff.fixed.length} tone={diff.fixed.length ? "ok" : undefined} />
              <Stat label="Unchanged" value={diff.unchanged.length} />
            </div>
          </Panel>
        )}

        <Panel title="Findings">
          {scan.findings.length ? (
            <ul className="divide-y divide-line">
              {scan.findings.map((f) => (
                <li key={f.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityPill severity={f.severity} />
                    <span className="text-sm font-medium">{f.title}</span>
                    <span className="ml-auto font-code text-xs text-muted">
                      {f.file}
                      {f.line ? `:${f.line}` : ""}
                    </span>
                  </div>
                  <p className="text-sm text-muted">{f.description}</p>
                  <p className="text-sm">
                    <span className="font-medium">Fix: </span>
                    {f.recommendation}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{scan.status === "done" ? "No findings. That means no check fired, not that the contract is safe." : "Findings appear when the scan finishes."}</Empty>
          )}
        </Panel>

        <Panel title="Subnet calls behind this report">
          <CallList calls={calls} />
        </Panel>
      </Body>
    </>
  );
}
