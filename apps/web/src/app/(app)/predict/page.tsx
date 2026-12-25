import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignalBar, StanceBar } from "@/components/fan-chart";
import { Loading } from "@/components/loading";
import { Body, ErrorNote, money, PageHead, Panel, pct, RiskPill, SourceBadge } from "@/components/ui";
import { ASSETS, assetView } from "@/lib/service";

export default function PredictPage() {
  return (
    <>
      <PageHead
        title="Market predictions"
        sub="24-hour forecasts from Synth (SN50), miner positioning from Vanta (SN8) and conflict-event pressure from Numinous (SN6), combined into one signal per asset."
      />
      <Suspense fallback={<Loading rows={4} />}>
        <AssetGrid />
      </Suspense>
    </>
  );
}

async function AssetGrid() {
  await connection();
  const views = await Promise.all(ASSETS.map((a) => assetView(a, "24h")));
  return (
    <Body>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {views.map((v) => {
          const last = v.forecast?.points.at(-1);
          return (
            <Link key={v.asset} href={`/predict/${v.asset}`} className="block rounded-xl border border-line bg-panel p-4 transition-colors hover:border-edge">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-semibold">{v.asset}</span>
                <span className="flex items-center gap-1.5">
                  {v.calls.slice(0, 1).map((c) => (
                    <SourceBadge key={c.id} source={c.source} />
                  ))}
                  <RiskPill level={v.risk} />
                </span>
              </div>
              {v.forecast && last ? (
                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-muted">Spot</dt>
                    <dd className="font-medium tabular-nums">{money(v.forecast.spot)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">24h median</dt>
                    <dd className="font-medium tabular-nums">{money(last.p50)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Volatility</dt>
                    <dd className="font-medium tabular-nums">{pct(v.forecast.volatility)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-xs text-muted">{v.forecastError}</p>
              )}
              {v.consensus && (
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px] text-muted">
                    <span>Vanta miners ({v.consensus.miners})</span>
                    <span>
                      {pct(v.consensus.long)} long · {pct(v.consensus.short)} short
                    </span>
                  </div>
                  <StanceBar long={v.consensus.long} flat={v.consensus.flat} short={v.consensus.short} />
                </div>
              )}
              {v.consensusError && <div className="mt-3"><ErrorNote>Vanta: {v.consensusError}</ErrorNote></div>}
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[11px] text-muted">
                  <span>Combined signal</span>
                  <span className="font-medium text-fg tabular-nums">
                    {v.signal.score > 0 ? "+" : ""}
                    {v.signal.score}
                  </span>
                </div>
                <SignalBar score={v.signal.score} />
              </div>
            </Link>
          );
        })}
      </div>
      <Panel title="How the combined signal is computed">
        <ul className="list-disc space-y-1 px-8 py-3 text-xs text-muted">
          <li>Synth direction (weight 0.5): the expected move of the 24h median from spot, where a 2% move counts as ±100.</li>
          <li>Vanta consensus (weight 0.3): (long − short) / (long + short) among miners with a position on the pair.</li>
          <li>Event pressure (weight 0.2): the highest probability of a conflict-type event in the latest Numinous round, as a negative push. It is macro context, not specific to the asset.</li>
          <li>When a source is missing (Synth has no HBAR), its weight is spread over the others.</li>
        </ul>
      </Panel>
    </Body>
  );
}
