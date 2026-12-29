import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { compact, Delta, LevelPill, MarketSourceNote, SignalBar, SubnetMark, tao } from "@/components/market/bits";
import { SubnetPriceChart } from "@/components/market/subnet-price-chart";
import { TradeList } from "@/components/market/trade-list";
import { TradeTicket } from "@/components/market/trade-ticket";
import { Body, PageHead, Panel } from "@/components/ui";
import { InputError } from "@/lib/service";
import { parseNetuid, subnetMarketView } from "@/lib/market/view";

export default function TradePage(props: PageProps<"/market/[netuid]/trade">) {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ netuid: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { netuid: raw } = await params;
  const sp = await searchParams;
  let v: Awaited<ReturnType<typeof subnetMarketView>>;
  try {
    v = await subnetMarketView(parseNetuid(raw));
  } catch (e) {
    if (e instanceof InputError) notFound();
    throw e;
  }
  const s = v.subnet;
  const side = sp.side === "sell" ? "sell" : "buy";
  const type = sp.type === "limit" ? "limit" : "market";

  return (
    <>
      <PageHead title={`Check a trade · SN${s.netuid}`} crumbs={["Market", `SN${s.netuid}`, "Trade check"]}>
        <MarketSourceNote source={v.source} fetchedAt={v.fetchedAt} />
      </PageHead>
      <Body>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line bg-panel px-4 py-3">
          <Link href={`/market/${s.netuid}`} className="flex items-center gap-2.5">
            <SubnetMark netuid={s.netuid} name={s.name} />
            <span className="text-lg font-semibold">{s.name}</span>
            <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">SN{s.netuid}</span>
          </Link>
          <Item label="Price" value={`τ ${tao(s.price)}`} sub={`$${(s.price * v.taoUsd).toFixed(2)}`} />
          <Item label="Change 24h" value={<Delta v={s.change24h} className="text-sm" />} />
          <Item label="Volume 24h" value={`τ ${compact(s.volume24h)}`} />
          <Item label="Market cap" value={`τ ${compact(s.marketCap)}`} />
          <Item label="TAO in pool" value={`τ ${compact(s.taoInPool)}`} />
          <div className="ml-auto flex items-center gap-3">
            <span className="text-[11px] text-muted">Structure</span>
            <LevelPill score={v.structural.score} level={v.structural.level} />
            <span className="text-[11px] text-muted">Signal</span>
            <SignalBar v={v.signal.score} />
          </div>
        </div>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px_360px]">
          <Panel className="min-w-0">
            <SubnetPriceChart netuid={s.netuid} name={s.name} initial={v.candles} height={560} live={v.source === "live"} className="p-4" />
          </Panel>
          <Panel title="Trades" sub="Recent swaps on the pool">
            <TradeList trades={v.trades} split />
          </Panel>
          <Panel className="self-start xl:sticky xl:top-4">
            <TradeTicket subnet={s} vol={v.dailyVol} structural={{ score: v.structural.score, level: v.structural.level }} signal={v.signal.score} initialSide={side} initialType={type} />
          </Panel>
        </section>

        <Panel title="Why this subnet scores the way it does" sub="Structural findings that feed the check. Each one subtracts its points from 100.">
          <ul className="grid gap-x-6 gap-y-2 p-4 text-xs sm:grid-cols-2">
            {v.structural.flags.map((f) => (
              <li key={f.label} className="flex gap-2.5">
                <span className={`mt-1 size-2 shrink-0 rounded-full ${f.tone === "bad" ? "bg-bad" : f.tone === "warn" ? "bg-warn" : "bg-ok"}`} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{f.label}.</span> <span className="text-muted">{f.detail}</span>
                </span>
                {f.weight > 0 && <span className="font-mono text-bad">−{f.weight}</span>}
              </li>
            ))}
          </ul>
        </Panel>
      </Body>
    </>
  );
}

function Item({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted">{label}</div>
      <div className="font-mono text-sm font-medium tabular-nums">
        {value}
        {sub && <span className="ml-1.5 text-[11px] text-muted">{sub}</span>}
      </div>
    </div>
  );
}
