import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Body, PageHead, Panel } from "@/components/ui";
import { subnetHealth } from "@/lib/health";

export default function SubnetsPage() {
  return (
    <>
      <PageHead title="Subnets" sub="The Bittensor subnets vibit integrates, whether each one runs live on this server, and how its calls went over the last 24 hours." />
      <Suspense fallback={<Loading rows={3} />}>
        <SubnetsContent />
      </Suspense>
    </>
  );
}

async function SubnetsContent() {
  await connection();
  const rows = await subnetHealth();
  return (
    <Body>
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map(({ meta, live, keySet, calls, errors, p50, last, lastError }) => (
          <Panel key={meta.id} title={`SN${meta.netuid} · ${meta.name}`} sub={meta.produces} actions={<span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${live ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{live ? "live" : "mock"}</span>}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 p-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-muted">Sector</dt>
                <dd className="capitalize">{meta.sector}</dd>
              </div>
              <div>
                <dt className="text-muted">Calls 24h</dt>
                <dd className="tabular-nums">{calls}</dd>
              </div>
              <div>
                <dt className="text-muted">Error rate</dt>
                <dd className={`tabular-nums ${errors ? "text-bad" : ""}`}>{calls ? `${Math.round((errors / calls) * 100)}%` : "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Median latency</dt>
                <dd className="tabular-nums">{p50 != null ? `${p50} ms` : "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted">Credentials</dt>
                <dd>{meta.keyEnv ? `${meta.keyEnv}: ${keySet ? "set" : "not set"}` : "none needed"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted">Netuid checked</dt>
                <dd>{meta.verified}</dd>
              </div>
              <div className="col-span-2 sm:col-span-4">
                <dt className="text-muted">Last call</dt>
                <dd>{last ? `${last.operation} · ${last.status} · ${last.startedAt.slice(0, 19).replace("T", " ")} UTC` : "none yet"}</dd>
                {lastError && <dd className="mt-1 text-bad">{lastError}</dd>}
              </div>
              <div className="col-span-2 sm:col-span-4">
                <a href={meta.docs} target="_blank" rel="noreferrer" className="text-muted underline">
                  {meta.docs}
                </a>
              </div>
            </dl>
          </Panel>
        ))}
      </div>
    </Body>
  );
}
