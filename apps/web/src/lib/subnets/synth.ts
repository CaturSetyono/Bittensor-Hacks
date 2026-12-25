// SN50 Synth: probabilistic price forecasts. Docs: https://docs.synthdata.co/rest-api.md
// Auth "Authorization: Apikey <key>", 1 credit per call. No HBAR coverage.
import { lognormalQuantile, Z } from "../risk/quantiles";
import { getJson, memo, recordCall } from "./call";
import { mockSpot, type Asset } from "./mock-market";
import { isLive } from "./registry";
import type { FanPoint, Horizon, PriceForecast, Result } from "./types";

const BASE = process.env.SYNTH_API_URL ?? "https://api.synthdata.co";
/** Professional plan: $199 for 20,000 credits. An estimate, shown as such. */
const COST_PER_CALL = 199 / 20_000;

export const SYNTH_ASSETS: Asset[] = ["BTC", "ETH", "SOL", "XRP", "HYPE"];
export const synthCovers = (asset: string) => (SYNTH_ASSETS as string[]).includes(asset);

const STEP_MIN = 5;
const steps = (h: Horizon) => (h === "1h" ? 12 : 288);

type Percentiles = Record<string, number>;
type ApiPercentiles = { current_price: number; forecast_start_time?: string; forecast_future: { percentiles: Percentiles[] } };
type ApiLiquidation = {
  forecast_start_time: string;
  current_price: number;
  data: { price_change: string; long_liquidation_probability: Record<string, number>; short_liquidation_probability: Record<string, number> }[];
};

export type LiquidationTable = { currentPrice: number; asOf: string; rows: { priceChange: string; long: Record<string, number>; short: Record<string, number> }[] };

const pick = (p: Percentiles, k: string) => p[k] ?? p[String(Number(k))] ?? NaN;

/** Synth gives one percentile object per 5-minute step. Keep every step for 1h and one per hour for 24h. */
export function toFan(raw: ApiPercentiles, horizon: Horizon, start: Date): FanPoint[] {
  const every = horizon === "1h" ? 1 : 12;
  return raw.forecast_future.percentiles
    .map((p, i) => ({ i, p }))
    .filter(({ i }) => i % every === 0)
    .map(({ i, p }) => ({
      t: new Date(start.getTime() + i * STEP_MIN * 60_000).toISOString(),
      p05: pick(p, "0.05"),
      p20: pick(p, "0.2"),
      p50: pick(p, "0.5"),
      p80: pick(p, "0.8"),
      p95: pick(p, "0.95"),
    }))
    .filter((pt) => [pt.p05, pt.p50, pt.p95].every(Number.isFinite));
}

/** Annualised volatility implied by the 5–95% band at the last point. */
export function fanVolatility(points: FanPoint[], hours: number): number {
  const last = points[points.length - 1];
  if (!last || hours <= 0) return 0;
  const s = (Math.log(last.p95) - Math.log(last.p05)) / (2 * Z.p95);
  return Number((s / Math.sqrt(hours / (24 * 365))).toFixed(4));
}

function mockForecast(asset: Asset, horizon: Horizon, now: Date): PriceForecast {
  const hour = Math.floor(now.getTime() / 3_600_000);
  const { spot, vol } = mockSpot(asset, hour);
  const n = steps(horizon);
  const every = horizon === "1h" ? 1 : 12;
  const points: FanPoint[] = [];
  for (let i = 0; i <= n; i += every) {
    const h = (i * STEP_MIN) / 60;
    points.push({
      t: new Date(now.getTime() + i * STEP_MIN * 60_000).toISOString(),
      p05: lognormalQuantile(spot, vol, h, Z.p05),
      p20: lognormalQuantile(spot, vol, h, Z.p20),
      p50: lognormalQuantile(spot, vol, h, Z.p50),
      p80: lognormalQuantile(spot, vol, h, Z.p80),
      p95: lognormalQuantile(spot, vol, h, Z.p95),
    });
  }
  return { asset, horizon, spot, generatedAt: now.toISOString(), points, volatility: Number(vol.toFixed(4)) };
}

export async function priceForecast(asset: Asset, horizon: Horizon): Promise<Result<PriceForecast>> {
  if (!synthCovers(asset)) throw new Error(`Synth does not cover ${asset}`);
  const live = isLive("synth");
  const endpoint = `${BASE}/insights/prediction-percentiles?asset=${asset}&horizon=${horizon}`;
  return memo(`synth:${asset}:${horizon}:${live}`, 5 * 60_000, () => recordCall(
    { subnet: "synth", operation: "prediction_percentiles", endpoint, input: { asset, horizon }, source: live ? "live" : "mock", costUsd: live ? COST_PER_CALL : 0 },
    async () => {
      const now = new Date();
      if (!live) return mockForecast(asset, horizon, now);
      const raw = await getJson<ApiPercentiles>(endpoint, { headers: { Authorization: `Apikey ${process.env.SYNTH_API_KEY}` } });
      const start = raw.forecast_start_time ? new Date(raw.forecast_start_time) : now;
      const points = toFan(raw, horizon, start);
      if (!points.length) throw new Error("Synth returned no percentiles");
      return { asset, horizon, spot: raw.current_price, generatedAt: start.toISOString(), points, volatility: fanVolatility(points, horizon === "1h" ? 1 : 24) };
    },
  ));
}

/** Synth's own liquidation probabilities for price moves (live only). In mock mode the app uses its own approximation. */
export async function liquidationTable(asset: Asset): Promise<Result<LiquidationTable> | null> {
  if (!synthCovers(asset) || !isLive("synth")) return null;
  const endpoint = `${BASE}/insights/liquidation?asset=${asset}`;
  return memo(`synth-liq:${asset}`, 5 * 60_000, () => recordCall({ subnet: "synth", operation: "liquidation", endpoint, input: { asset }, source: "live", costUsd: COST_PER_CALL }, async () => {
    const raw = await getJson<ApiLiquidation>(endpoint, { headers: { Authorization: `Apikey ${process.env.SYNTH_API_KEY}` } });
    return {
      currentPrice: raw.current_price,
      asOf: raw.forecast_start_time,
      rows: raw.data.map((d) => ({ priceChange: d.price_change, long: d.long_liquidation_probability, short: d.short_liquidation_probability })),
    };
  }));
}
