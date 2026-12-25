import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Body, Empty, PageHead, Panel, shortHash, SourceBadge } from "@/components/ui";
import { store } from "@/lib/store";
import { SUBNET_LIST } from "@/lib/subnets/registry";

export default function LedgerPage(props: PageProps<"/ledger">) {
  return (
    <>
      <PageHead title="Provenance" sub="Every subnet call vibit made: which subnet, which operation, how long it took, and SHA-256 hashes of the exact input and output. Live calls and mock data are labeled." />
      <Suspense fallback={<Loading rows={2} />}>
        <LedgerContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function LedgerContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const subnet = typeof sp.subnet === "string" ? sp.subnet : undefined;
  const calls = await store.calls({ subnet, limit: 300 });
  return (
    <Body>
      <div className="flex flex-wrap gap-2 text-xs">
        <a href="/ledger" className={`rounded-md border px-2 py-1 ${!subnet ? "border-fg font-medium" : "border-line text-muted"}`}>
          All
        </a>
        {SUBNET_LIST.map((s) => (
          <a key={s.id} href={`/ledger?subnet=${s.id}`} className={`rounded-md border px-2 py-1 ${subnet === s.id ? "border-fg font-medium" : "border-line text-muted"}`}>
            SN{s.netuid} {s.name}
          </a>
        ))}
        <a href={`/api/v1/calls${subnet ? `?subnet=${subnet}` : ""}`} className="ml-auto rounded-md border border-line px-2 py-1 text-muted hover:text-fg">
          JSON
        </a>
      </div>
      <Panel>
        {calls.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-muted">
                <tr className="border-b border-line">
                  {["Time (UTC)", "Source", "Subnet", "Operation", "Status", "Latency", "Cost", "Input", "Output", "Id"].map((h) => (
                    <th key={h} className="px-3 py-2 font-normal whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id} id={c.id} className="border-b border-line last:border-0 target:bg-accent-soft">
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{c.startedAt.slice(5, 19).replace("T", " ")}</td>
                    <td className="px-3 py-2">
                      <SourceBadge source={c.source} />
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      SN{c.netuid} {c.subnet}
                    </td>
                    <td className="px-3 py-2 font-mono">{c.operation}</td>
                    <td className={`px-3 py-2 ${c.status === "ok" ? "text-ok" : "text-bad"}`} title={c.error}>
                      {c.status}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.latencyMs} ms</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.costUsd ? `$${c.costUsd.toFixed(4)}` : "—"}</td>
                    <td className="px-3 py-2 font-code" title={c.inputHash}>
                      {shortHash(c.inputHash)}
                    </td>
                    <td className="px-3 py-2 font-code" title={c.outputHash ?? c.error}>
                      {shortHash(c.outputHash)}
                    </td>
                    <td className="px-3 py-2 font-code text-muted">{c.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No calls recorded on this server yet. Open a forecast or run a scan.</Empty>
        )}
      </Panel>
      <p className="text-xs text-muted">Records are kept on this server instance{process.env.VIBIT_STORE_FILE ? " and saved to disk" : " in memory"}. The endpoint shows the URL template, with no keys.</p>
    </Body>
  );
}
