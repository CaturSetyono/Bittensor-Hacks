import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { compact, Delta, LevelPill, MarketSourceNote, SignalBar, SubnetMark, tao } from "@/components/market/bits";
import { SubnetPriceChart } from "@/components/market/subnet-price-chart";
import { GovernancePanel } from "@/components/market/governance-panel";
import { TradeList } from "@/components/market/trade-list";
import { Body, PageHead, Panel } from "@/components/ui";
import { InputError } from "@/lib/service";
import { governanceView, parseNetuid, subnetMarketView } from "@/lib/market/view";

export default function SubnetMarketPage(props: PageProps<"/market/[netuid]">) {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <Content params={props.params} />
    </Suspense>
  );
}

const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;

async function Content({ params }: { params: Promise<{ netuid: string }> }) {
  await connection();
  const { netuid: raw } = await params;
  let v: Awaited<ReturnType<typeof subnetMarketView>>;
  try {
    v = await subnetMarketView(parseNetuid(raw));
  } catch (e) {
    if (e instanceof InputError) notFound();
    throw e;
  }
  const s = v.subnet;
  const usd = v.taoUsd;
  const gov = await governanceView(s.netuid);
  const ageDays = s.registeredAt ? Math.round((Date.parse(v.fetchedAt) - Date.parse(s.registeredAt)) / 86_400_000) : null;

  return (
    <>
      <PageHead title={`${s.name} · SN${s.netuid}`} crumbs={["Market", `SN${s.netuid}`]}>
        <MarketSourceNote source={v.source} fetchedAt={v.fetchedAt} />
        <Link href={`/studio?netuid=${s.netuid}`} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:bg-surface">
          Open in Studio
        </Link>
        <Link href={`/market/${s.netuid}/trade`} className="rounded-md bg-fg px-2.5 py-1 text-xs font-semibold text-panel hover:opacity-90">
          Check a trade
        </Link>
      </PageHead>
      <Body>
        <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-start gap-4">
              <SubnetMark netuid={s.netuid} name={s.name} size="size-14" text="text-xl" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-3xl font-semibold tracking-tight">
                    {s.name} <span className="text-muted">SN{s.netuid}</span>
                  </h2>
                  <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-white">Rank #{s.rank}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
                  {s.owner && <span title={s.owner}>owner {s.owner.slice(0, 6)}…{s.owner.slice(-4)}</span>}
                  {s.registeredAt && <span>registered {s.registeredAt.slice(0, 10)}</span>}
                  {s.url && (
                    <a href={s.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-fg hover:underline">
                      website
                    </a>
                  )}
                  {s.github && (
                    <a href={s.github} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-fg hover:underline">
                      github
                    </a>
                  )}
                </div>
                {s.description && <p className="mt-2 max-w-3xl text-sm">{s.description}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Fig label="Price" value={`τ ${tao(s.price)}`} sub={<span className="flex flex-wrap gap-x-2">${(s.price * usd).toFixed(2)} <Delta v={s.change24h} className="text-[11px]" /></span>} big />
              <Fig label="Market cap" value={`$${compact(s.marketCapUsd)}`} sub={`τ ${compact(s.marketCap)}`} />
              <Fig label="FDV" value={`$${compact(s.fdvUsd)}`} sub={s.totalSupply ? `${compact(s.totalSupply)} α supply` : ""} />
              <Fig label="Volume 24h" value={`$${compact(s.volume24hUsd)}`} sub={`τ ${compact(s.volume24h)}`} />
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-muted">
              <span>
                1H <Delta v={s.change1h} />
              </span>
              <span>
                24H <Delta v={s.change24h} />
              </span>
              <span>
                7D <Delta v={s.change7d} />
              </span>
              <span>
                30D <Delta v={s.change30d} />
              </span>
            </div>

            <Panel>
              <SubnetPriceChart netuid={s.netuid} name={s.name} initial={v.candles} live={v.source === "live"} className="p-4" />
            </Panel>

            <div className="grid gap-4 md:grid-cols-2">
              <Panel title="Liquidity" sub="Constant-product pool between TAO and the subnet's alpha.">
                <Rows
                  rows={[
                    ["TAO in pool", `${compact(s.taoInPool)} τ`, `$${compact(s.taoInPool * usd)}`],
                    ["Alpha in pool", `${compact(s.alphaInPool)} α`, ""],
                    ["Move price +2%", v.liquidity.move2 ? `${compact(v.liquidity.move2)} τ` : "—", v.liquidity.move2 ? `$${compact(v.liquidity.move2 * usd)}` : ""],
                    ["Move price +5%", v.liquidity.move5 ? `${compact(v.liquidity.move5)} τ` : "—", v.liquidity.move5 ? `$${compact(v.liquidity.move5 * usd)}` : ""],
                    ["Swap fee", `${(s.feeRate * 100).toFixed(3)}%`, ""],
                  ]}
                />
              </Panel>
              <Panel title="Emissions" sub="Share of network emission and who receives it.">
                <Rows
                  rows={[
                    ["Emission", `${s.emission.toFixed(2)}%`, s.emissionTrend30d !== null ? `${s.emissionTrend30d > 0 ? "+" : ""}${s.emissionTrend30d.toFixed(2)} pts 30d` : ""],
                    ["Owner cut", s.ownerCut !== null ? `${(s.ownerCut * 100).toFixed(0)}%` : "—", ""],
                    ["Active miners", s.activeMiners !== null ? String(s.activeMiners) : "—", ""],
                    ["Emission on", s.emissionEnabled === null ? "—" : s.emissionEnabled ? "yes" : "no", ""],
                    ["Net TAO flow", s.flowNetTao !== null ? `${compact(s.flowNetTao)} τ` : "—", ""],
                  ]}
                />
              </Panel>
              <Panel title="Decentralization" sub="How spread out the staked alpha is.">
                <div className="space-y-3 p-4">
                  <Meter label="Top 10 share" value={s.top10} />
                  <Rows
                    flush
                    rows={[
                      ["Holders", s.holders !== null ? s.holders.toLocaleString("en-US") : "—", ""],
                      ["Nakamoto coefficient", s.nakamoto !== null ? String(s.nakamoto) : "—", "holders needed for a majority"],
                    ]}
                  />
                </div>
              </Panel>
              <Panel title="Registration" sub="Deregistration pressure from the network's prune order.">
                <Rows
                  rows={[
                    ["Deregistration risk", s.immune ? "immune" : (s.deregRisk ?? "—"), s.pruneRank ? `prune rank ${s.pruneRank}` : ""],
                    ["Age", ageDays !== null ? `${ageDays} days` : "—", ""],
                    ["Daily volatility", v.dailyVol !== null ? `${(v.dailyVol * 100).toFixed(1)}%` : "—", "from hourly candles"],
                  ]}
                />
              </Panel>
            </div>
            <GovernancePanel g={gov} explanation={gov.explanation} />
          </div>

          <aside className="space-y-4">
            <a href="#governance" className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3 hover:border-edge">
              <span>
                <span className="block text-sm font-semibold">Governance</span>
                <span className="text-xs text-muted">{gov.flags.find((f) => f.weight > 0)?.label ?? "No governance findings"}</span>
              </span>
              <LevelPill score={gov.score} level={gov.level} />
            </a>
            <Panel title="Structural risk" sub="Security view of the token: higher is safer." actions={<LevelPill score={v.structural.score} level={v.structural.level} />}>
              <div className="px-4 pt-4">
                <div className="flex items-end gap-2">
                  <span className="text-4xl font-semibold tabular-nums">{v.structural.score}</span>
                  <span className="pb-1 text-sm text-muted">/ 100 · {v.structural.level} risk</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-surface">
                  <div className={`h-1.5 rounded-full ${v.structural.level === "high" ? "bg-bad" : v.structural.level === "elevated" ? "bg-warn" : "bg-ok"}`} style={{ width: `${v.structural.score}%` }} />
                </div>
              </div>
              <ul className="space-y-2.5 p-4 text-xs">
                {v.structural.flags.map((f) => (
                  <li key={f.label} className="flex gap-2.5">
                    <span className={`mt-1 size-2 shrink-0 rounded-full ${DOT[f.tone]}`} />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{f.label}.</span> <span className="text-muted">{f.detail}</span>
                    </span>
                    {f.weight > 0 && <span className="font-mono text-bad tabular-nums">−{f.weight}</span>}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Market signal" sub="Prediction view: −100 bearish, +100 bullish.">
              <div className="space-y-3 p-4">
                <SignalBar v={v.signal.score} />
                <ul className="space-y-1.5 text-xs">
                  {v.signal.parts.map((p) => (
                    <li key={p.label} className="flex items-center justify-between gap-2">
                      <span className="text-muted">
                        {p.label} <span className="font-mono">×{p.weight}</span>
                      </span>
                      <span className={`font-mono tabular-nums ${p.value > 0 ? "text-ok" : p.value < 0 ? "text-bad" : "text-muted"}`}>
                        {p.value > 0 ? "+" : ""}
                        {(p.value * 100).toFixed(0)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>
            <Panel title="Recent trades">
              <TradeList trades={v.trades.slice(0, 14)} />
            </Panel>
          </aside>
        </section>
      </Body>
    </>
  );
}

function Fig({ label, value, sub, big }: { label: string; value: string; sub?: React.ReactNode; big?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`mt-1 font-semibold tracking-tight tabular-nums ${big ? "text-2xl" : "text-xl"}`}>{value}</div>
      {sub && <div className="mt-0.5 font-mono text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

function Rows({ rows, flush }: { rows: [string, string, string][]; flush?: boolean }) {
  return (
    <dl className={`divide-y divide-line text-sm ${flush ? "" : "px-4"}`}>
      {rows.map(([k, val, hint]) => (
        <div key={k} className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right">
            <span className="font-mono tabular-nums">{val}</span>
            {hint && <span className="ml-2 text-[11px] text-muted">{hint}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Meter({ label, value }: { label: string; value: number | null }) {
  const p = value === null ? null : Math.round(value * 100);
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums">{p === null ? "—" : `${p}%`}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-surface">{p !== null && <div className={`h-1.5 rounded-full ${p > 80 ? "bg-bad" : p > 60 ? "bg-warn" : "bg-accent"}`} style={{ width: `${p}%` }} />}</div>
    </div>
  );
}
