import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { MarketSourceNote } from "@/components/market/bits";
import { Studio, type FactInfo } from "@/components/studio/studio";
import { TopBar } from "@/components/ui";
import { governance } from "@/lib/market/governance";
import { InputError } from "@/lib/service";
import { marketOverview, parseNetuid, parseResolution, subnetMarketView } from "@/lib/market/view";
import type { Facts } from "@/lib/studio/script";

export default function StudioPage(props: PageProps<"/studio">) {
  return (
    <Suspense fallback={<Loading rows={8} />}>
      <Content searchParams={props.searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const ov = await marketOverview();
  const rows = ov.rows.filter((r) => r.netuid !== 0);
  let netuid: number;
  let res: ReturnType<typeof parseResolution>;
  let v: Awaited<ReturnType<typeof subnetMarketView>>;
  try {
    netuid = one(sp.netuid) ? parseNetuid(one(sp.netuid)) : (rows.find((r) => r.netuid === 64) ?? rows[0]).netuid;
    res = parseResolution(one(sp.res) ?? "1h");
    v = await subnetMarketView(netuid, res);
  } catch (e) {
    if (e instanceof InputError) notFound();
    throw e;
  }
  const s = v.subnet;
  const g = await governance(s);
  const inv = g.investigation;

  const factInfo: FactInfo[] = [
    { key: "structural", label: "Structural score", value: v.structural.score, hint: "0 to 100, higher is safer: concentration, miners, liquidity, deregistration" },
    { key: "governance", label: "Governance score", value: g.score, hint: "0 to 100, higher is safer: takeover, owner selling, SN134 findings" },
    { key: "signal", label: "Market signal", value: v.signal.score, hint: "−100 to 100: momentum, price against moving price, net TAO flow" },
    { key: "vol", label: "Daily volatility", value: v.dailyVol === null ? null : v.dailyVol * 100, unit: "%", hint: "From hourly log returns, in percent" },
    { key: "pool", label: "TAO in pool", value: s.taoInPool, unit: " τ", hint: "TAO side of the subnet pool" },
    { key: "top10", label: "Top 10 holders", value: s.concentrationMeasured && s.top10 !== null ? s.top10 * 100 : null, unit: "%", hint: "Share of staked alpha held by the top 10, in percent" },
    { key: "holders", label: "Holders", value: s.holders, hint: "Number of alpha holders" },
    { key: "miners", label: "Active miners", value: s.activeMiners, hint: "Miners currently active" },
    { key: "owner_net", label: "Owner net, 30d", value: g.owner30d.net, unit: " τ", hint: "Owner alpha bought minus sold over 30 days, in TAO" },
    { key: "sandwiches", label: "Sandwich trades", value: inv ? inv.sandwiches.length : null, hint: "Sandwich trades found by SN134 Chain Insights over 7 days" },
  ];
  const facts: Facts = Object.fromEntries(factInfo.map((f) => [f.key, f.value]));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TopBar crumbs={["vibit", "Studio", `SN${s.netuid}`]}>
        <MarketSourceNote source={v.source} fetchedAt={v.fetchedAt} />
        {inv && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-muted">
            <span className={`rounded px-1 py-px text-[10px] font-semibold uppercase ${g.investigationRecorded ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`}>{g.investigationRecorded ? "mock" : "live"}</span>
            SN134 facts
          </span>
        )}
      </TopBar>
      <Studio
        netuid={s.netuid}
        name={s.name}
        res={res}
        candles={v.candles}
        list={rows.slice(0, 60).map((r) => ({ netuid: r.netuid, name: r.name, price: r.price, change24h: r.change24h, structural: r.structural, signal: r.signal }))}
        facts={facts}
        factInfo={factInfo}
      />
    </div>
  );
}
