// Position risk from a forecast fan: liquidation probability and value at risk.
import type { PriceForecast } from "../subnets/types";
import { probBelow, Z } from "./quantiles";

export type PositionInput = { side: "long" | "short"; entry: number; size: number; leverage: number; maintenanceMargin?: number };

export type PositionRisk = {
  liquidationPrice: number;
  /** Probability the price crosses the liquidation level at least once before the horizon. */
  liquidationProbability: number;
  /** Loss at the 5% worst outcome at the horizon, in quote currency (positive = loss). */
  var95: number;
  pnlAtMedian: number;
  horizon: string;
  method: string;
};

/**
 * Liquidation price for an isolated position: the entry moved by (1/leverage − maintenance margin).
 * The crossing probability uses the reflection principle on a driftless lognormal: about 2 × P(end beyond the level),
 * capped at 1, with the band at each step of the fan. This is an approximation and the UI says so.
 */
export function positionRisk(forecast: PriceForecast, p: PositionInput): PositionRisk {
  const mm = p.maintenanceMargin ?? 0.005;
  const lev = Math.max(1, p.leverage);
  const dist = Math.max(0, 1 / lev - mm);
  const liq = p.side === "long" ? p.entry * (1 - dist) : p.entry * (1 + dist);
  const units = p.size / p.entry;

  let crossing = 0;
  for (const pt of forecast.points) {
    const below = probBelow(liq, pt);
    const beyond = p.side === "long" ? below : 1 - below;
    crossing = Math.max(crossing, Math.min(1, 2 * beyond));
  }
  if (lev <= 1 && p.side === "long") crossing = 0;

  const last = forecast.points[forecast.points.length - 1];
  const worst = p.side === "long" ? last.p05 : last.p95;
  const pnl = (price: number) => (p.side === "long" ? price - p.entry : p.entry - price) * units * lev;
  return {
    liquidationPrice: liq,
    liquidationProbability: Number(crossing.toFixed(4)),
    var95: Math.max(0, -pnl(worst)),
    pnlAtMedian: pnl(last.p50),
    horizon: forecast.horizon,
    method: `isolated margin, maintenance ${(mm * 100).toFixed(1)}%, reflection approximation on the ${Object.keys(Z).length}-band fan`,
  };
}
