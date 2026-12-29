import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { AccountSearch } from "@/components/market/account-search";
import { LevelPill, MarketSourceNote, SubnetMark } from "@/components/market/bits";
import { SecurityBoard, type BoardRow } from "@/components/market/security-board";
import { Body, PageHead, Panel } from "@/components/ui";
import { structuralRisk } from "@/lib/market/risk";
import { dependencyGovernance, marketOverview } from "@/lib/market/view";

export default function GovernancePage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <Content />
    </Suspense>
  );
}

const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;

async function Content() {
  await connection();
  const [ov, deps] = await Promise.all([marketOverview(), dependencyGovernance()]);
  const at = Date.parse(ov.fetchedAt);
  const rows: BoardRow[] = ov.rows.map((r) => {
    const st = structuralRisk(r, at);
    const top = st.flags.find((f) => f.weight > 0);
    return { netuid: r.netuid, name: r.name, rank: r.rank, structural: r.structural, level: r.level, top10: r.concentrationMeasured ? r.top10 : null, nakamoto: r.concentrationMeasured ? r.nakamoto : null, activeMiners: r.activeMiners, taoInPool: r.taoInPool, deregRisk: r.deregRisk, immune: r.immune, ownerCut: r.ownerCut, holders: r.holders, topFlag: top ? top.detail : null };
  });
  const high = rows.filter((r) => r.level === "high").length;
  const noMiners = rows.filter((r) => r.activeMiners === 0).length;

  return (
    <>
      <PageHead title="Subnet governance" crumbs={["Security", "Subnet governance"]} sub="Security intelligence beyond contracts: who controls each subnet, whether its ownership can be taken over, whether its owner is selling, and how fragile its token is.">
        <MarketSourceNote source={ov.source} fetchedAt={ov.fetchedAt} />
      </PageHead>
      <Body>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi label="Subnets checked" value={String(rows.length)} />
          <Kpi label="High structural risk" value={String(high)} tone="bad" />
          <Kpi label="No active miners" value={String(noMiners)} tone="warn" />
        </div>

        <Panel title="The subnets vibit runs on" sub="A takeover or an owner exit here is a supply-chain risk for every forecast and scan vibit returns. Agent quill checks these on every run.">
          <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-5">
            {deps.map(({ row, gov }) => {
              const worst = gov.flags.filter((f) => f.weight > 0).slice(0, 2);
              return (
                <Link key={row.netuid} href={`/market/${row.netuid}#governance`} className="group flex flex-col gap-3 bg-panel p-4 hover:bg-surface-2">
                  <div className="flex items-center gap-2.5">
                    <SubnetMark netuid={row.netuid} name={row.name} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium group-hover:underline">{row.name}</div>
                      <div className="font-mono text-[11px] text-muted">SN{row.netuid}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="flex items-center gap-1.5 text-muted">
                      Governance <LevelPill score={gov.score} level={gov.level} />
                    </span>
                    <span className="flex items-center gap-1.5 text-muted">
                      Structure <LevelPill score={row.structural} level={row.level} />
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {worst.length ? (
                      worst.map((f) => (
                        <li key={f.label} className="flex gap-2">
                          <span className={`mt-1 size-1.5 shrink-0 rounded-full ${DOT[f.tone]}`} />
                          <span className="text-muted">
                            <span className="font-medium text-fg">{f.label}.</span> {f.detail}
                          </span>
                        </li>
                      ))
                    ) : (
                      <li className="flex gap-2 text-muted">
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-ok" />
                        No governance findings.
                      </li>
                    )}
                  </ul>
                </Link>
              );
            })}
          </div>
        </Panel>

        <Panel title="Check a coldkey" sub="Labels, risk labels and money flows of any Bittensor coldkey from the Chain Insights graph (SN134): an owner, a whale, or the wallet you are about to trade against.">
          <AccountSearch />
        </Panel>

        <Panel title="Every subnet, weakest first" sub="Structural score from holders, control, miners, pool depth and deregistration. Open a subnet for its takeover and owner-selling check.">
          <SecurityBoard rows={rows} />
        </Panel>
      </Body>
    </>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "bad" | "warn" }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`mt-1 text-3xl font-semibold tabular-nums ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : ""}`}>{value}</div>
    </div>
  );
}
