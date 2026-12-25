import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { ProbBar, SignalBar } from "@/components/fan-chart";
import { Loading } from "@/components/loading";
import { WatchButton } from "@/components/watch-button";
import { Body, CallList, Empty, ErrorNote, PageHead, Panel, pct, RiskPill, Stat } from "@/components/ui";
import { InputError, riskBrief } from "@/lib/service";

export default function BriefPage(props: PageProps<"/brief/[target]">) {
  return (
    <Suspense fallback={<Loading rows={4} label="Building the brief" />}>
      <BriefContent params={props.params} />
    </Suspense>
  );
}

async function BriefContent({ params }: { params: Promise<{ target: string }> }) {
  await connection();
  const target = decodeURIComponent((await params).target);
  let brief;
  try {
    brief = await riskBrief(target);
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return (
      <>
        <PageHead title="Risk Brief" crumbs={["Risk Brief", target]} />
        <Body>
          <ErrorNote>{e.message}</ErrorNote>
        </Body>
      </>
    );
  }
  const watchKind = brief.kind === "asset" ? "asset" : brief.kind === "contract" ? "contract" : "entity";

  return (
    <>
      <PageHead title={brief.title} crumbs={["Risk Brief", brief.target]}>
        <RiskPill level={brief.risk} />
        <WatchButton kind={watchKind} target={brief.target} />
      </PageHead>
      <Body>
        {brief.errors.map((e) => (
          <ErrorNote key={e}>{e}</ErrorNote>
        ))}

        <Panel title="Narrative" sub={brief.narrativeSource === "chutes" ? "Written by an LLM on Chutes (SN64) from the facts below only." : "Template text (mock mode or Chutes unavailable)."}>
          <p className="px-4 py-3 text-sm leading-6">{brief.narrative}</p>
        </Panel>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Market signal" value={brief.market ? `${brief.market.score > 0 ? "+" : ""}${brief.market.score}` : "—"} />
          <Stat label="Forecast volatility" value={brief.volatility != null ? pct(brief.volatility) : "—"} />
          <Stat label="Security score" value={brief.security ? `${brief.security.score}/100` : "—"} />
          <Stat label="Top event probability" value={brief.events.top[0] ? pct(brief.events.top[0].probability) : "—"} />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {brief.market && (
            <Panel title="Market" actions={brief.kind === "asset" && <Link href={`/predict/${brief.target}`} className="text-xs text-muted hover:text-fg">Open forecast →</Link>}>
              <ul className="divide-y divide-line">
                {brief.market.parts.map((p) => (
                  <li key={p.label} className="space-y-1 px-4 py-2.5">
                    <div className="flex justify-between text-xs">
                      <span>{p.label}</span>
                      <span className="tabular-nums">{Math.round(p.value)}</span>
                    </div>
                    <SignalBar score={p.value} />
                    <p className="text-[11px] text-muted">{p.note}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {brief.security && (
            <Panel title="Security" actions={<Link href={`/security/${brief.security.scan.id}`} className="text-xs text-muted hover:text-fg">Open report →</Link>}>
              <div className="grid grid-cols-5 gap-2 p-4 text-center text-xs">
                {Object.entries(brief.security.counts).map(([k, n]) => (
                  <div key={k} className="rounded-lg bg-surface-2 p-2">
                    <div className="text-lg font-semibold tabular-nums">{n}</div>
                    <div className="text-muted capitalize">{k}</div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          <Panel title="Events" sub={brief.kind === "asset" ? "Macro conflict events (not specific to the asset)" : "Statements mentioning this entity"}>
            {brief.events.top.length ? (
              <ul className="divide-y divide-line text-xs">
                {brief.events.top.map((g) => (
                  <li key={g.key} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span>
                      {g.entity} <span className="text-muted">{g.relation?.toLowerCase().replace(/_/g, " ")}</span> {g.counterparty}
                    </span>
                    <span className="flex items-center gap-2 tabular-nums">
                      {pct(g.probability)} <ProbBar p={g.probability} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No event statements.</Empty>
            )}
          </Panel>
        </div>

        <Panel title="Subnet calls behind this brief">
          <CallList calls={brief.calls} />
        </Panel>
      </Body>
    </>
  );
}
