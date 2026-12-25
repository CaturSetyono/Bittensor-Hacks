import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Body, Empty, PageHead, Panel } from "@/components/ui";
import { WatchControls, RemoveWatch } from "@/components/watch-controls";
import { store } from "@/lib/store";
import { EVENT_ALERT, VOL_ALERT } from "@/lib/watch";

export default function WatchlistPage() {
  return (
    <>
      <PageHead title="Watchlist" sub={`Alerts when forecast volatility goes above ${VOL_ALERT * 100}%, the market signal passes ±60, an event reaches ${EVENT_ALERT * 100}%, or a running scan finishes. A cron job checks every item; you can also check now.`} />
      <Suspense fallback={<Loading rows={2} />}>
        <WatchContent />
      </Suspense>
    </>
  );
}

const href = (kind: string, target: string) => (kind === "asset" ? `/predict/${target}` : kind === "contract" ? `/security/${target}` : `/brief/${encodeURIComponent(target)}`);

async function WatchContent() {
  await connection();
  const [items, alerts] = await Promise.all([store.watchlist(), store.alerts(50)]);
  return (
    <Body>
      <WatchControls />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Watching (${items.length})`}>
          {items.length ? (
            <ul className="divide-y divide-line text-sm">
              {items.map((w) => (
                <li key={w.id} className="flex items-center gap-3 px-4 py-2">
                  <span className="w-16 text-xs text-muted capitalize">{w.kind}</span>
                  <Link href={href(w.kind, w.target)} className="font-medium hover:underline">
                    {w.target}
                  </Link>
                  <span className="ml-auto">
                    <RemoveWatch id={w.id} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing yet. Add an asset (BTC), an entity (Iran) or a scan id.</Empty>
          )}
        </Panel>
        <Panel title="Alerts">
          {alerts.length ? (
            <ul className="divide-y divide-line text-xs">
              {alerts.map((a) => (
                <li key={a.id} className="px-4 py-2">
                  <div className="text-sm">{a.message}</div>
                  <div className="text-muted">
                    {a.kind} · {a.at.slice(0, 16).replace("T", " ")}
                    {a.callId && (
                      <>
                        {" "}
                        ·{" "}
                        <a href={`/ledger#${a.callId}`} className="underline">
                          {a.callId}
                        </a>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No alerts.</Empty>
          )}
        </Panel>
      </div>
    </Body>
  );
}
