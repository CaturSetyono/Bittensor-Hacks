import { connection } from "next/server";
import { Suspense } from "react";
import { ProbBar } from "@/components/fan-chart";
import { Loading } from "@/components/loading";
import { WatchButton } from "@/components/watch-button";
import { Body, CallList, Empty, ErrorNote, PageHead, Panel, pct, SourceBadge, Stat } from "@/components/ui";
import { isConflict } from "@/lib/risk/score";
import { eventsView } from "@/lib/service";

export default function EventsPage(props: PageProps<"/events">) {
  return (
    <>
      <PageHead title="Event radar" sub="Numinous (SN6) miners forecast which relationships between companies, countries and groups appear in the news over the next 30 days. One line per statement; the probability is the mean across the miners who made it." />
      <Suspense fallback={<Loading rows={3} />}>
        <EventsContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function EventsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const conflictOnly = sp.conflict === "1";
  const v = await eventsView(q || undefined);
  const groups = conflictOnly ? v.groups.filter((g) => isConflict(g.relation)) : v.groups;

  return (
    <Body>
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Filter by entity (e.g. Iran, Amazon, European Union)" className="h-9 min-w-64 flex-1 rounded-lg border border-line bg-panel px-3 text-sm outline-none focus:border-accent" />
        <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm">
          <input type="checkbox" name="conflict" value="1" defaultChecked={conflictOnly} /> Conflict-type only
        </label>
        <button className="h-9 rounded-lg bg-fg px-4 text-sm font-medium text-bg">Apply</button>
        {q && <WatchButton kind="entity" target={q} />}
      </form>

      {v.error && <ErrorNote>{v.error}</ErrorNote>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Round" value={v.round ? v.round.publishedAt.slice(0, 10) : "—"} hint={v.round?.id} />
        <Stat label="Round status" value={v.round?.status ?? "—"} />
        <Stat label="Miners in round" value={v.round?.miners ?? "—"} />
        <Stat label="Statements shown" value={`${groups.length} (from ${v.raw})`} />
      </div>

      <Panel title="Forecast statements" actions={v.calls[0] && <SourceBadge source={v.calls[0].source} />}>
        {groups.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 font-normal">Statement</th>
                  <th className="px-4 py-2 font-normal">Place</th>
                  <th className="px-4 py-2 font-normal">By</th>
                  <th className="px-4 py-2 text-right font-normal">Miners</th>
                  <th className="px-4 py-2 text-right font-normal">Probability</th>
                </tr>
              </thead>
              <tbody>
                {groups.slice(0, 150).map((g) => (
                  <tr key={g.key} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">
                      <a href={`/brief/${encodeURIComponent(g.entity)}`} className="font-medium hover:underline">
                        {g.entity}
                      </a>{" "}
                      <span className={isConflict(g.relation) ? "text-bad" : "text-muted"}>{g.relation?.toLowerCase().replace(/_/g, " ") ?? "—"}</span> {g.counterparty}
                    </td>
                    <td className="px-4 py-2 text-muted">{g.place ?? "—"}</td>
                    <td className="px-4 py-2 text-muted tabular-nums">{g.horizonEnd.slice(0, 10)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{g.miners}</td>
                    <td className="px-4 py-2">
                      <span className="flex items-center justify-end gap-2 tabular-nums">
                        {pct(g.probability)} <ProbBar p={g.probability} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No released forecasts match.</Empty>
        )}
      </Panel>
      <Panel title="Subnet calls behind this page">
        <CallList calls={v.calls} />
      </Panel>
    </Body>
  );
}
