import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { compact, Delta, MarketSourceNote, SubnetMark } from "@/components/market/bits";
import { MarketTable } from "@/components/market/market-table";
import { Body, PageHead, Panel } from "@/components/ui";
import { marketOverview, type MarketRow } from "@/lib/market/view";

export const metadata = { title: "Subnet market · vibit" };

export default function MarketPage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <MarketContent />
    </Suspense>
  );
}

async function MarketContent() {
  await connection();
  const v = await marketOverview();
  const risky = v.rows.filter((r) => r.level === "high").length;
  return (
    <>
      <PageHead title="Subnet market" crumbs={["Market"]} sub="Every Bittensor subnet token with its price, pool and emission, plus two vibit scores: structure (who holds it, who mines it, how deep the pool is) and market signal.">
        <MarketSourceNote source={v.source} fetchedAt={v.fetchedAt} />
      </PageHead>
      <Body>
        <section className="grid gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          <Big label="Subnets market cap" usd={v.totals.marketCapUsd} t={v.totals.marketCap} />
          <Big label="Subnets FDV" usd={v.totals.fdvUsd} sub={`${v.totals.count} subnets`} />
          <Big label="Volume 24h" usd={v.totals.volume24hUsd} t={v.totals.volume24h} />
          <Top title="Most traded (24h)" rows={v.mostTraded} value={(r) => <span className="font-mono text-xs tabular-nums">${compact(r.volume24hUsd)}</span>} />
          <Top title="Top gainers (24h)" rows={v.gainers} value={(r) => <Delta v={r.change24h} />} />
          <Top title="Top losers (24h)" rows={v.losers} value={(r) => <Delta v={r.change24h} />} />
        </section>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="rounded-md bg-bad-soft px-2 py-1 font-medium text-bad">{risky} subnets with high structural risk</span>
          <span>TAO ${v.taoUsd.toFixed(2)}</span>
          <span>·</span>
          <span>Structure and signal are vibit scores on top of the market data.</span>
        </div>
        <Panel>
          <MarketTable rows={v.rows} taoUsd={v.taoUsd} />
        </Panel>
      </Body>
    </>
  );
}

function Big({ label, usd, t, sub }: { label: string; usd: number; t?: number; sub?: string }) {
  const s = compact(usd);
  const unit = s.slice(-1);
  const num = /[KMB]/.test(unit) ? s.slice(0, -1) : s;
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
        ${num}
        <span className="text-muted">{/[KMB]/.test(unit) ? unit : ""}</span>
      </div>
      <div className="mt-1 font-mono text-[11px] text-muted">{t !== undefined ? `τ ${compact(t)}` : sub}</div>
    </div>
  );
}

function Top({ title, rows, value }: { title: string; rows: MarketRow[]; value: (r: MarketRow) => React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div className="px-1 text-[11px] text-muted">{title}</div>
      <ol className="mt-2 space-y-1">
        {rows.map((r, i) => (
          <li key={r.netuid}>
            <Link href={`/market/${r.netuid}`} className="flex items-center gap-2 rounded-md px-1 py-0.5 text-xs hover:bg-surface">
              <span className="w-3 font-mono text-muted">{i + 1}</span>
              <SubnetMark netuid={r.netuid} name={r.name} size="size-4" text="text-[9px]" rounded="rounded" />
              <span className="min-w-0 flex-1 truncate">
                {r.name} <span className="font-mono text-muted">SN{r.netuid}</span>
              </span>
              {value(r)}
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
