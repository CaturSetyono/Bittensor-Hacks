// Scoring used by the Risk Brief. Each formula is shown in the UI next to its result, so keep the
// explanations below in step with the code.
import type { EventGroup } from "../subnets/numinous";
import type { Finding, MinerConsensus, PriceForecast } from "../subnets/types";

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export type SignalPart = { label: string; value: number; weight: number; note: string };
export type Signal = { score: number; parts: SignalPart[] };

/**
 * Market signal, from −100 (bearish) to +100 (bullish).
 * - Synth direction: (median at the horizon − spot) / spot, scaled so a 2% expected move is ±100. Weight 0.5.
 * - Vanta consensus: (long − short) / (long + short), ±1 mapped to ±100. Weight 0.3.
 * - Event pressure: the highest probability among conflict-type events for related entities, as a negative push. Weight 0.2.
 * Weights of missing parts are spread over the parts that are present.
 */
export function marketSignal(input: { forecast?: PriceForecast | null; consensus?: MinerConsensus | null; eventPressure?: number | null }): Signal {
  const parts: SignalPart[] = [];
  if (input.forecast?.points.length) {
    const last = input.forecast.points[input.forecast.points.length - 1];
    const move = (last.p50 - input.forecast.spot) / input.forecast.spot;
    parts.push({ label: "Synth direction", value: clamp((move / 0.02) * 100, -100, 100), weight: 0.5, note: `median ${(move * 100).toFixed(2)}% over ${input.forecast.horizon}` });
  }
  if (input.consensus) {
    const { long, short } = input.consensus;
    const v = long + short > 0 ? ((long - short) / (long + short)) * 100 : 0;
    parts.push({ label: "Vanta consensus", value: clamp(v, -100, 100), weight: 0.3, note: `${Math.round(long * 100)}% long / ${Math.round(short * 100)}% short` });
  }
  if (input.eventPressure != null) {
    parts.push({ label: "Event pressure", value: -clamp(input.eventPressure * 100, 0, 100), weight: 0.2, note: `top conflict event ${(input.eventPressure * 100).toFixed(0)}%` });
  }
  const total = parts.reduce((s, p) => s + p.weight, 0);
  const score = total > 0 ? parts.reduce((s, p) => s + p.value * p.weight, 0) / total : 0;
  return { score: Math.round(score), parts };
}

/** Relations that signal conflict or disruption rather than ordinary business. */
const CONFLICT = /ATTACK|STRIKE|SANCTION|INVADE|BLOCKADE|SEIZE|BOMB|SHELL|MISSILE|DRONE|CLASH|ARREST|BAN|TARIFF|EMBARGO|HACK/i;

export function eventPressure(groups: EventGroup[]): number | null {
  const conflict = groups.filter((g) => isConflict(g.relation));
  if (!conflict.length) return null;
  return Math.max(...conflict.map((g) => g.probability));
}

/** Relations that end or pause a conflict ("HALTS_STRIKES", "LIFTS_SANCTIONS") are de-escalation, not conflict. */
const DEESCALATION = /HALT|CEASE|END|LIFT|EASE|SUSPEND|STOP|PAUSE|WITHDRAW|RELEASE|PEACE|TRUCE|LOWER/i;
export const isConflict = (relation: string | null) => Boolean(relation && CONFLICT.test(relation) && !DEESCALATION.test(relation));

const PENALTY = { critical: 40, high: 20, medium: 8, low: 3, info: 0 } as const;

/**
 * Security score from 100 (no findings) down to 0. Each finding subtracts:
 * critical 40, high 20, medium 8, low 3, info 0. Only scans that finished count.
 */
export function securityScore(findings: Finding[]): { score: number; counts: Record<keyof typeof PENALTY, number> } {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  const penalty = (Object.keys(counts) as (keyof typeof PENALTY)[]).reduce((s, k) => s + counts[k] * PENALTY[k], 0);
  return { score: clamp(100 - penalty, 0, 100), counts };
}

export type RiskLevel = "low" | "elevated" | "high";

export function riskLevel(input: { volatility?: number | null; security?: number | null; eventPressure?: number | null }): RiskLevel {
  const flags = [
    input.volatility != null && input.volatility > 1.0,
    input.security != null && input.security < 60,
    input.eventPressure != null && input.eventPressure > 0.5,
  ].filter(Boolean).length;
  const severe = (input.security != null && input.security < 30) || (input.volatility != null && input.volatility > 1.5);
  return severe || flags >= 2 ? "high" : flags === 1 ? "elevated" : "low";
}
