import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FanChart, SignalBar, StanceBar } from "@/components/fan-chart";
import { Loading } from "@/components/loading";
import { PositionForm } from "@/components/position-form";
import { WatchButton } from "@/components/watch-button";
import { Body, CallList, ErrorNote, money, PageHead, Panel, pct, RiskPill, Stat } from "@/components/ui";
import { calibration } from "@/lib/risk/calibration";
import { assetView, isAsset, type Asset } from "@/lib/service";
import { synthCovers } from "@/lib/subnets/synth";

export default function AssetPage(props: PageProps<"/predict/[asset]">) {
  return (
    <Suspense fallback={<Loading rows={4} />}>
      <AssetContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function AssetContent({ params, searchParams }: { params: Promise<{ asset: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { asset: raw } = await params;
  const sp = await searchParams;
  const asset = raw.toUpperCase();
  if (!isAsset(asset)) notFound();
  const horizon = sp.h === "1h" ? "1h" : "24h";
  const [v, cal] = await Promise.all([assetView(asset as Asset, horizon), calibration()]);
  const last = v.forecast?.points.at(-1);
  const calRow = cal.rows.find((r) => r.asset === asset && r.horizon === horizon);

  return (
    <>
      <PageHead title={`${asset} forecast`} crumbs={["Predict", asset]} sub={`${horizon} horizon. Every value below links to the subnet call that produced it.`}>
        {(["1h", "24h"] as const).map((h) => (
          <Link key={h} href={`/predict/${asset}?h=${h}`} className={`rounded-md border px-2 py-1 text-xs ${h === horizon ? "border-fg font-medium" : "border-line text-muted hover:text-fg"}`}>
            {h}
          </Link>
        ))}
        <WatchButton kind="asset" target={asset} />
      </PageHead>
      <Body>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Spot" value={v.forecast ? money(v.forecast.spot) : "—"} />
          <Stat label={`${horizon} median`} value={last ? money(last.p50) : "—"} />
          <Stat label="90% band" value={last ? `${money(last.p05)} – ${money(last.p95)}` : "—"} />
          <Stat label="Forecast volatility" value={v.forecast ? pct(v.forecast.volatility) : "—"} tone={v.forecast && v.forecast.volatility > 1 ? "bad" : undefined} hint="Annualised, implied by the 5–95% band" />
          <Stat label="Combined signal" value={`${v.signal.score > 0 ? "+" : ""}${v.signal.score}`} tone={v.signal.score > 20 ? "ok" : v.signal.score < -20 ? "bad" : undefined} />
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Panel title="Synth price fan (SN50)" sub="Shaded: 5–95% and 20–80% of simulated paths. Line: median. Dashed: current price." actions={<RiskPill level={v.risk} />}>
            <div className="p-4">{v.forecast ? <FanChart points={v.forecast.points} spot={v.forecast.spot} /> : <ErrorNote>{v.forecastError}</ErrorNote>}</div>
          </Panel>

          <div className="space-y-4">
            <Panel title="Vanta miner positioning (SN8)" sub={v.consensus?.delayed ? "Tier 0: positions are delayed 24 hours." : undefined}>
              <div className="space-y-3 p-4 text-sm">
                {v.consensus ? (
                  <>
                    <StanceBar long={v.consensus.long} flat={v.consensus.flat} short={v.consensus.short} />
                    <div className="grid grid-cols-3 text-xs">
                      <span className="text-ok">{pct(v.consensus.long)} long</span>
                      <span className="text-center text-muted">{pct(v.consensus.flat)} flat</span>
                      <span className="text-right text-bad">{pct(v.consensus.short)} short</span>
                    </div>
                    <p className="text-xs text-muted">
                      {v.consensus.miners} miners with a position on {asset}/USDC. Top 10 miners&apos; average all-time return: {pct(v.consensus.topMinerReturn, 1)}.
                    </p>
                  </>
                ) : (
                  <ErrorNote>{v.consensusError}</ErrorNote>
                )}
              </div>
            </Panel>

            <Panel title="Signal breakdown">
              <ul className="divide-y divide-line">
                {v.signal.parts.map((p) => (
                  <li key={p.label} className="space-y-1.5 px-4 py-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">
                        {p.label} <span className="text-muted">× {p.weight}</span>
                      </span>
                      <span className="tabular-nums">{Math.round(p.value)}</span>
                    </div>
                    <SignalBar score={p.value} />
                    <p className="text-[11px] text-muted">{p.note}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>

        {synthCovers(asset) && v.forecast && <PositionForm asset={asset} horizon={horizon} spot={v.forecast.spot} />}

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Macro event pressure (Numinous SN6)" sub="Conflict-type events with the highest probability in the latest round. Context, not specific to this asset.">
            <ul className="divide-y divide-line text-xs">
              {v.macro.top.slice(0, 5).map((g) => (
                <li key={g.key} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span>
                    {g.entity} <span className="text-muted">{g.relation?.toLowerCase().replace(/_/g, " ")}</span> {g.counterparty}
                    {g.place && <span className="text-muted"> · {g.place}</span>}
                  </span>
                  <span className="tabular-nums">{pct(g.probability)}</span>
                </li>
              ))}
              {!v.macro.top.length && <li className="px-4 py-3 text-muted">{v.macro.error ?? "No conflict events in the latest round."}</li>}
            </ul>
          </Panel>
          <Panel title="Calibration" sub="Did the real price land inside Synth's 5–95% band? A calibrated forecast is near 90%.">
            <div className="grid grid-cols-3 gap-3 p-4">
              <Stat label="Settled" value={calRow?.settled ?? 0} />
              <Stat label="Coverage" value={calRow?.coverage != null ? pct(calRow.coverage) : "—"} />
              <Stat label="Median error" value={calRow?.medianError != null ? pct(calRow.medianError, 2) : "—"} />
            </div>
            <p className="px-4 pb-4 text-xs text-muted">{calRow?.pending ?? 0} forecast(s) waiting for their horizon to pass. Forecasts are saved once per hour when this page or the API is used.</p>
          </Panel>
        </div>

        <Panel title="Subnet calls behind this page">
          <CallList calls={v.calls} />
        </Panel>
      </Body>
    </>
  );
}
