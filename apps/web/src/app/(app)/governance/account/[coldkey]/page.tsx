import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { LevelPill, compact } from "@/components/market/bits";
import { Body, CallList, ErrorNote, PageHead, Panel, SourceBadge } from "@/components/ui";
import { accountView, parseColdkey } from "@/lib/market/view";

const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export default function AccountPage({ params }: PageProps<"/governance/account/[coldkey]">) {
  return (
    <Suspense fallback={<Loading rows={4} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ coldkey: string }> }) {
  await connection();
  const { coldkey: raw } = await params;
  let key: string;
  try {
    key = parseColdkey(decodeURIComponent(raw));
  } catch (e) {
    return (
      <Body>
        <ErrorNote>{e instanceof Error ? e.message : String(e)}</ErrorNote>
      </Body>
    );
  }
  let v: Awaited<ReturnType<typeof accountView>>;
  try {
    v = await accountView(key);
  } catch (e) {
    return (
      <>
        <PageHead title={short(key)} crumbs={["Security", "Subnet governance", "Account"]} />
        <Body>
          <ErrorNote>Chain Insights could not be read: {e instanceof Error ? e.message : String(e)}</ErrorNote>
        </Body>
      </>
    );
  }
  const c = v.card;
  return (
    <>
      <PageHead title={short(key)} crumbs={["Security", "Subnet governance", "Account"]} sub="What the Chain Insights graph (SN134) knows about this coldkey: its labels, its money in and out, and where its money went.">
        <span className="flex items-center gap-2 text-xs text-muted">
          <SourceBadge source={v.recorded ? "mock" : (v.calls[0]?.source ?? "mock")} /> Chain Insights · SN134
        </span>
      </PageHead>
      <Body>
        <p className="font-mono text-xs break-all text-muted">{key}</p>
        {v.error && <ErrorNote>Live read failed: {v.error}{v.recorded ? " Showing the recording from 29 Dec 2026." : ""}</ErrorNote>}
        {!c ? (
          v.error ? null : (
            <ErrorNote>The graph has no record of this coldkey{v.calls[0]?.source === "mock" ? " in the recorded data (mock mode keeps only the owners of the five subnets vibit runs on)" : ""}.</ErrorNote>
          )
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
            <Panel title="Risk card" actions={<LevelPill score={v.score} level={v.level as "low" | "elevated" | "high"} />}>
              <div className="space-y-4 p-4">
                <div className="flex flex-wrap gap-1">
                  {c.labels.map((l) => (
                    <span key={l} className="rounded bg-surface px-1.5 py-px text-[11px] text-muted">
                      {l}
                    </span>
                  ))}
                </div>
                {(c.totalInUsd > 0 || c.totalOutUsd > 0) && (
                  <dl className="grid grid-cols-3 gap-2 text-center text-xs">
                    {[
                      ["In", c.totalInUsd],
                      ["Out", c.totalOutUsd],
                      ["Net", c.netFlowUsd],
                    ].map(([k, n]) => (
                      <div key={k as string} className="rounded-lg bg-surface p-2">
                        <dt className="text-[10px] text-muted">{k}</dt>
                        <dd className="font-mono tabular-nums">${compact(n as number)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <ul className="space-y-2 text-xs">
                  {v.flags.map((f) => (
                    <li key={f.label} className="flex gap-2.5">
                      <span className={`mt-1 size-2 shrink-0 rounded-full ${DOT[f.tone]}`} />
                      <span>
                        <span className="font-medium">{f.label}.</span> <span className="text-muted">{f.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {v.owns.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {v.owns.map((o) => (
                      <Link key={o.netuid} href={`/market/${o.netuid}#governance`} className="rounded-md border border-line px-2 py-1 hover:bg-surface-2">
                        SN{o.netuid} {o.name}
                      </Link>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-muted">Labels come from the graph and describe addresses, not intent. A missing label is not proof of safety.</p>
              </div>
            </Panel>
            <Panel title="Where its money went" sub="Largest outgoing flows in the graph (USD, all time). Open an address to follow it.">
              <table className="w-full text-xs">
                <thead className="text-left text-[11px] text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 font-medium">To</th>
                    <th className="px-4 py-2 font-medium">Labels</th>
                    <th className="px-4 py-2 text-right font-medium">USD</th>
                    <th className="px-4 py-2 text-right font-medium">Last</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {c.flows.map((f) => (
                    <tr key={f.to}>
                      <td className="px-4 py-2 font-mono">
                        <Link href={`/governance/account/${f.to}`} className={`hover:underline ${f.riskLevels.some((l) => l === "high" || l === "critical") ? "text-bad" : ""}`} title={f.to}>
                          {short(f.to)}
                        </Link>
                      </td>
                      <td className="px-4 py-2 text-muted">{f.labels.join(" · ") || "—"}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">${compact(f.usd)}</td>
                      <td className="px-4 py-2 text-right text-muted tabular-nums">{f.lastAt?.slice(0, 10) ?? "—"}</td>
                    </tr>
                  ))}
                  {!c.flows.length && (
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-muted">
                        No outgoing flows in the graph.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Panel>
          </div>
        )}
        <Panel title="Subnet calls">
          <CallList calls={v.calls} />
        </Panel>
      </Body>
    </>
  );
}
