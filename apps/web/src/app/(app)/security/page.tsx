import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { ScanForm } from "@/components/scan-form";
import { Body, Empty, PageHead, Panel, SeverityPill } from "@/components/ui";
import { securityScore } from "@/lib/risk/score";
import { bitsecAvailable } from "@/lib/subnets/bitsec";
import { store } from "@/lib/store";

export default function SecurityPage() {
  return (
    <>
      <PageHead title="Contract security" sub="Paste Solidity or upload files. With a Bitsec (SN60) worker configured, a Bitsec agent audits the code, and Chutes (SN64) explains the findings in plain language." />
      <Suspense fallback={<Loading rows={2} />}>
        <SecurityContent />
      </Suspense>
    </>
  );
}

async function SecurityContent() {
  await connection();
  const scans = await store.scans(30);
  const engine = bitsecAvailable() ? "bitsec" : "heuristic";
  return (
    <Body>
      <Link href="/governance" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3 hover:border-edge">
        <span>
          <span className="block text-sm font-semibold">Subnet governance</span>
          <span className="text-xs text-muted">Beyond contracts: takeover risk, owner selling and fragile tokens across every Bittensor subnet.</span>
        </span>
        <span className="text-xs font-medium">Open →</span>
      </Link>
      <ScanForm engine={engine} />
      <Panel title="Recent scans">
        {scans.length ? (
          <ul className="divide-y divide-line">
            {scans.map((s) => {
              const sec = s.status === "done" ? securityScore(s.findings) : null;
              const worst = s.findings[0]?.severity;
              return (
                <li key={s.id}>
                  <Link href={`/security/${s.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-surface-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted">{s.engine === "bitsec" ? "Bitsec SN60" : "heuristic (not a subnet)"}</span>
                    <span className="text-xs text-muted capitalize">{s.status}</span>
                    <span className="ml-auto flex items-center gap-2 text-xs">
                      {worst && <SeverityPill severity={worst} />}
                      {sec && <span className="tabular-nums">score {sec.score}/100</span>}
                      <span className="text-muted">{s.createdAt.slice(0, 16).replace("T", " ")}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>No scans yet. Try the sample contract above.</Empty>
        )}
      </Panel>
    </Body>
  );
}
