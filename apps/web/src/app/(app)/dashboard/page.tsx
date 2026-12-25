import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgentAvatar } from "@/components/agent-canvas";
import { BriefBox } from "@/components/brief-box";
import { SignalBar } from "@/components/fan-chart";
import { Bar, Ring, Slant } from "@/components/slant";
import { ago, Chip, Empty, money, PageHead, Panel, pct, RiskPill, SeverityPill } from "@/components/ui";
import { dashboardData, type AgentRow } from "@/lib/dashboard";
import { dataMode, SUBNET_LIST } from "@/lib/subnets/registry";

const SUB = "Risk intelligence from Bittensor subnets, acted on by five agents. Every number links to the subnet call behind it.";

export default function Dashboard() {
  return (
    <div className="pb-10">
      <PageHead title="Dashboard" sub={SUB}>
        <Chip>data: {dataMode()}</Chip>
        <Chip>{SUBNET_LIST.length} subnets</Chip>
      </PageHead>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

const STATUS: Record<AgentRow["status"], string> = { clear: "bg-ok-soft text-ok", flagged: "bg-warn-soft text-warn", alert: "bg-bad-soft text-bad", "not run": "bg-surface text-muted" };
const RANK = { bad: 0, warn: 1, neutral: 2, ok: 3 } as const;
const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-muted" } as const;
const TOP: Record<AgentRow["status"], string> = { clear: "var(--ok)", flagged: "var(--warn)", alert: "var(--bad)", "not run": "var(--line)" };
const decisionTone = { ok: "text-ok", warn: "text-warn", bad: "text-bad", neutral: "text-muted" } as const;

async function DashboardContent() {
  await connection();
  const d = await dashboardData();
  const peak = Math.max(1, ...d.signals.map((s) => Math.abs(s.score)));
  const suggestions = ["BTC", "ETH", "Iran", ...(d.scans[0] ? [d.scans[0].id] : [])];

  return (
    <>
      <div className="grid gap-3 px-4 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
        <Slant accent="var(--accent)" index={1}>
          <div className="text-[11px] font-medium tracking-wide text-muted uppercase">Agents running</div>
          <div className="mt-2 text-4xl font-semibold tabular-nums">{d.agents.filter((a) => a.run).length}</div>
          <div className="mt-1 text-sm text-muted">
            {d.flagged} flagged · last run {d.lastRun ? ago(d.lastRun, d.now) : "never"}
          </div>
        </Slant>
        <Slant accent="#8b5cf6" index={2} className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium tracking-wide text-muted uppercase">Avg. market signal</div>
            <div className="mt-2 text-4xl font-semibold tabular-nums">
              {d.avgSignal > 0 ? "+" : ""}
              {d.avgSignal}
            </div>
            <div className="mt-1 text-sm text-muted">over {d.signals.length} assets, −100 to +100</div>
          </div>
          <div className="flex h-14 items-end gap-1" aria-hidden>
            {d.signals.map((s) => (
              <div key={s.asset} title={`${s.asset} ${s.score}`} className="w-1.5 rounded-full" style={{ height: `${Math.max(8, (Math.abs(s.score) / peak) * 100)}%`, background: s.score >= 0 ? "#8b5cf6" : "var(--line)", boxShadow: s.score >= 0 ? "0 0 10px #8b5cf6" : undefined }} />
            ))}
          </div>
        </Slant>
        <Slant accent="var(--warn)" index={3}>
          <div className="text-[11px] font-medium tracking-wide text-muted uppercase">Subnet calls (24h)</div>
          <div className="mt-2 text-4xl font-semibold tabular-nums">{d.stats.calls}</div>
          <div className="mt-1 text-sm text-muted">
            {d.callsLive} live · {d.callsMock} mock · {d.stats.errors} errors
          </div>
        </Slant>
        <Slant accent="var(--ok)" index={4}>
          <div className="text-[11px] font-medium tracking-wide text-muted uppercase">Avg. security score</div>
          <div className={`mt-2 text-4xl font-semibold tabular-nums ${d.security ? (d.security.avg < 60 ? "text-bad" : "text-ok") : ""}`}>{d.security ? d.security.avg : "—"}</div>
          <div className="mt-1 truncate text-sm text-muted">{d.security ? `${d.security.count} scan(s) · lowest: ${d.security.worst.scan.name}` : "no finished scans"}</div>
        </Slant>
      </div>

      <div className="mt-3 px-4 sm:px-6">
        <BriefBox suggestions={suggestions} />
      </div>

      <div className="mt-8 flex items-end justify-between px-4 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold">Agents</h2>
          <p className="text-sm text-muted">Latest decision of each agent</p>
        </div>
        <Link href="/agents" className="text-sm text-muted hover:text-fg">
          Agent network →
        </Link>
      </div>
      <ul className="mt-3 grid gap-3 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 xl:grid-cols-5">
        {d.agents.map((a) => {
          const picks = a.run ? [...a.run.decisions].sort((x, y) => RANK[x.tone] - RANK[y.tone]).slice(0, 3) : [];
          return (
            <li key={a.def.id}>
              <Link href={`/agents/${a.def.id}`} className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel p-4 transition hover:-translate-y-0.5 hover:border-edge">
                <span aria-hidden className="absolute inset-x-0 top-0 h-0.5" style={{ background: TOP[a.status] }} />
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface">
                    <AgentAvatar id={a.def.id} size={34} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{a.def.name}</span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium capitalize ${STATUS[a.status]}`}>{a.status}</span>
                    </div>
                    <div className="truncate text-xs text-muted">{a.def.role}</div>
                  </div>
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tabular-nums">{a.flagged}</span>
                  <span className="text-xs text-muted">flagged of {a.run?.decisions.length ?? 0} checked</span>
                </div>
                <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
                  {picks.length ? (
                    picks.map((p, i) => (
                      <li key={i} className="flex items-center gap-2" title={p.reason}>
                        <span className={`size-1.5 shrink-0 rounded-full ${DOT[p.tone]}`} />
                        <span className={`shrink-0 font-medium ${decisionTone[p.tone]}`}>{p.action}</span>
                        <span className="truncate text-muted">{p.target}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-muted">Not run yet</li>
                  )}
                </ul>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[10px] text-muted">
                  <span className="flex flex-wrap gap-1">
                    {a.def.subnets.map((sn) => (
                      <span key={sn} className="rounded border border-line px-1 py-px font-mono">
                        {sn}
                      </span>
                    ))}
                  </span>
                  <span className="shrink-0">{a.run ? ago(a.run.at, d.now) : "never"}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 flex items-end justify-between px-4 sm:px-6">
        <h2 className="text-lg font-semibold">Monitored agents</h2>
        <Link href="/agents" className="text-sm text-muted hover:text-fg">
          Open network →
        </Link>
      </div>
      <div className="mt-3 px-4 sm:px-6">
        <div className="overflow-x-auto rounded-xl border border-line bg-panel">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-line text-left text-[11px] tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium">Health</th>
                <th className="px-4 py-3 font-medium">Flagged</th>
                <th className="px-4 py-3 font-medium">Subnets</th>
                <th className="px-4 py-3 font-medium">Top decision</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {d.agents.map((a) => {
                const n = a.run?.decisions.length ?? 0;
                const rate = n ? Math.round((a.flagged / n) * 100) : 0;
                return (
                  <tr key={a.def.id} className="hover:bg-surface-2">
                    <td className="px-4 py-3">
                      <Link href={`/agents/${a.def.id}`} className="flex items-center gap-3">
                        <AgentAvatar id={a.def.id} size={36} />
                        <div>
                          <div className="font-medium">{a.def.name}</div>
                          <div className="text-xs text-muted">
                            {a.def.role} · {n} checked · last {a.run ? ago(a.run.at, d.now) : "never"}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Ring value={a.health} label={`health ${a.health}`} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Bar value={rate} color={rate >= 50 ? "var(--bad)" : rate > 0 ? "var(--warn)" : "var(--ok)"} />
                        <span className="w-14 text-right tabular-nums">
                          {a.flagged}/{n}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {a.def.subnets.map((s) => (
                          <span key={s} className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="max-w-64 px-4 py-3">
                      {a.top ? (
                        <Link href={a.top.href ?? `/agents/${a.def.id}`} className="block truncate hover:underline" title={a.top.reason}>
                          <span className={`font-medium ${decisionTone[a.top.tone]}`}>{a.top.action}</span> · {a.top.target}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium capitalize ${STATUS[a.status]}`}>{a.status}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 flex items-end justify-between px-4 sm:px-6">
        <h2 className="text-lg font-semibold">Markets</h2>
        <Link href="/predict" className="text-sm text-muted hover:text-fg">
          All forecasts →
        </Link>
      </div>
      <div className="mt-3 px-4 sm:px-6">
        <div className="overflow-x-auto rounded-xl border border-line bg-panel">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-[11px] tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Asset</th>
                <th className="px-4 py-3 text-right font-medium">Spot</th>
                <th className="px-4 py-3 text-right font-medium">Median 24h</th>
                <th className="px-4 py-3 text-right font-medium">Volatility</th>
                <th className="px-4 py-3 font-medium">Signal</th>
                <th className="px-4 py-3 font-medium">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {d.views.map((v) => (
                <tr key={v.asset} className="hover:bg-surface-2">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/predict/${v.asset}`} className="hover:underline">
                      {v.asset}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{v.forecast ? money(v.forecast.spot) : "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{v.forecast ? money(v.forecast.points.at(-1)!.p50) : "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{v.forecast ? pct(v.forecast.volatility) : "—"}</td>
                  <td className="w-44 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-8 text-right text-xs tabular-nums">{v.signal.score}</span>
                      <SignalBar score={v.signal.score} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <RiskPill level={v.risk} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 grid gap-4 px-4 sm:px-6 lg:grid-cols-3">
        <Panel title="Alerts" actions={<Link href="/watchlist" className="text-xs text-muted hover:text-fg">Watchlist ({d.watch.length}) →</Link>}>
          {d.alerts.length ? (
            <ul className="divide-y divide-line text-xs">
              {d.alerts.map((a) => (
                <li key={a.id} className="px-4 py-2">
                  <div>{a.message}</div>
                  <div className="text-muted">{ago(a.at, d.now)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No alerts yet. Watch an asset, entity or contract.</Empty>
          )}
        </Panel>
        <Panel title="Recent scans" actions={<Link href="/security" className="text-xs text-muted hover:text-fg">Security →</Link>}>
          {d.scans.length ? (
            <ul className="divide-y divide-line text-xs">
              {d.scans.map((s) => (
                <li key={s.id}>
                  <Link href={`/security/${s.id}`} className="flex items-center gap-2 px-4 py-2 hover:bg-surface-2">
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="text-muted">{s.status}</span>
                    <span className="ml-auto">{s.findings[0] ? <SeverityPill severity={s.findings[0].severity} /> : <span className="text-muted">no findings</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No scans yet.</Empty>
          )}
        </Panel>
        <Panel title="Top conflict events" actions={<Link href="/events?conflict=1" className="text-xs text-muted hover:text-fg">Events →</Link>}>
          {d.macro.top.length ? (
            <ul className="divide-y divide-line text-xs">
              {d.macro.top.map((g) => (
                <li key={g.key} className="flex justify-between gap-2 px-4 py-2">
                  <span>
                    {g.entity} <span className="text-muted">{g.relation?.toLowerCase().replace(/_/g, " ")}</span> {g.counterparty}
                  </span>
                  <span className="tabular-nums">{pct(g.probability)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{d.macro.error ?? "No conflict events."}</Empty>
          )}
        </Panel>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard">
      <div className="grid gap-3 px-4 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="sk h-[118px] rounded-xl" />
        ))}
      </div>
      <div className="mt-3 px-4 sm:px-6">
        <div className="sk h-[118px] rounded-xl" />
      </div>
      <div className="mt-8 px-4 sm:px-6">
        <h2 className="text-lg font-semibold">Monitored agents</h2>
        <div className="sk mt-3 h-[340px] rounded-xl" />
      </div>
    </div>
  );
}
