// Risk models for subnet alpha tokens: a structural score (security side), a market signal
// (prediction side) and a pre-trade check against the subnet's pool. Pure functions, no I/O.
import { normCdf } from "../risk/quantiles";
import type { Candle, SubnetMarket } from "./taoswap";

export type Tone = "ok" | "warn" | "bad" | "neutral";
export type Flag = { label: string; detail: string; tone: Tone; weight: number };
export type Level = "low" | "elevated" | "high";

export const levelOf = (score: number): Level => (score >= 75 ? "low" : score >= 50 ? "elevated" : "high");

const fmt = (x: number, d = 0) => x.toLocaleString("en-US", { maximumFractionDigits: d });

/**
 * Structural risk of holding a subnet token, 0..100 (higher is safer).
 * Starts at 100 and subtracts a fixed penalty per finding, so every point is explained by a flag.
 */
export function structuralRisk(s: SubnetMarket, nowMs: number): { score: number; level: Level; flags: Flag[] } {
  const flags: Flag[] = [];
  const add = (label: string, detail: string, weight: number) => flags.push({ label, detail, weight, tone: weight >= 15 ? "bad" : weight > 0 ? "warn" : "ok" });

  if (s.concentrationMeasured && s.top10 !== null) {
    const t = s.top10;
    if (t > 0.8) add("Holder concentration", `Top 10 holders own ${fmt(t * 100)}% of staked alpha.`, 25);
    else if (t > 0.6) add("Holder concentration", `Top 10 holders own ${fmt(t * 100)}% of staked alpha.`, 15);
    else if (t > 0.4) add("Holder concentration", `Top 10 holders own ${fmt(t * 100)}%.`, 6);
    else add("Holder concentration", `Top 10 holders own ${fmt(t * 100)}%.`, 0);
  }
  if (s.nakamoto !== null && s.concentrationMeasured) {
    if (s.nakamoto <= 2) add("Control", `${s.nakamoto} holder${s.nakamoto === 1 ? "" : "s"} can pass a majority.`, 15);
    else if (s.nakamoto <= 5) add("Control", `Nakamoto coefficient ${s.nakamoto}.`, 7);
    else add("Control", `Nakamoto coefficient ${s.nakamoto}.`, 0);
  }
  if (s.activeMiners !== null) {
    if (s.activeMiners === 0) add("Miners", "No active miners: the subnet produces nothing yet.", 20);
    else if (s.activeMiners < 10) add("Miners", `Only ${s.activeMiners} active miners.`, 8);
    else add("Miners", `${s.activeMiners} active miners.`, 0);
  }
  if (s.taoInPool < 1_000) add("Liquidity", `${fmt(s.taoInPool)} τ in the pool: small orders move the price.`, 20);
  else if (s.taoInPool < 10_000) add("Liquidity", `${fmt(s.taoInPool)} τ in the pool.`, 8);
  else add("Liquidity", `${fmt(s.taoInPool)} τ in the pool.`, 0);

  const dereg = s.deregRisk?.toLowerCase();
  if (s.immune) add("Deregistration", "Still in its immunity period.", 0);
  else if (dereg === "high" || dereg === "critical") add("Deregistration", `Deregistration risk ${dereg} (prune rank ${s.pruneRank ?? "?"}).`, 20);
  else if (dereg === "medium") add("Deregistration", `Deregistration risk medium (prune rank ${s.pruneRank ?? "?"}).`, 8);
  else if (dereg) add("Deregistration", `Deregistration risk ${dereg}.`, 0);

  if (s.ownerCut !== null && s.ownerCut > 0.18) add("Owner take", `Owner receives ${fmt(s.ownerCut * 100)}% of subnet emission.`, 6);
  if (s.emissionEnabled === false) add("Emission", "Emission is switched off for this subnet.", 10);
  if (s.registeredAt) {
    const days = (nowMs - Date.parse(s.registeredAt)) / 86_400_000;
    if (days < 30) add("Age", `Registered ${fmt(days)} days ago.`, 10);
  }
  if (s.holders !== null && s.holders < 100) add("Holders", `${s.holders} holders.`, 6);

  const score = Math.max(0, 100 - flags.reduce((a, f) => a + f.weight, 0));
  flags.sort((a, b) => b.weight - a.weight);
  return { score, level: levelOf(score), flags };
}

/** Daily volatility (as a fraction) from the log returns of a candle series. */
export function dailyVol(cs: Candle[]): number | null {
  if (cs.length < 3) return null;
  const step = (cs[cs.length - 1].time - cs[0].time) / (cs.length - 1);
  if (step <= 0) return null;
  const rets: number[] = [];
  for (let i = 1; i < cs.length; i++) if (cs[i - 1].close > 0 && cs[i].close > 0) rets.push(Math.log(cs[i].close / cs[i - 1].close));
  if (rets.length < 2) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1));
  return sd * Math.sqrt(86_400 / step);
}

/**
 * Market signal in -100..100: momentum (7d 0.35, 30d 0.2), price against its moving price (0.25)
 * and net TAO flow (0.2), each clipped, renormalised over the parts present.
 */
export function marketSignal(s: SubnetMarket): { score: number; parts: { label: string; value: number; weight: number }[] } {
  const clip = (x: number) => Math.max(-1, Math.min(1, x));
  const parts: { label: string; value: number; weight: number }[] = [];
  if (s.change7d !== null) parts.push({ label: "7-day momentum", value: clip(s.change7d / 25), weight: 0.35 });
  if (s.change30d !== null) parts.push({ label: "30-day momentum", value: clip(s.change30d / 40), weight: 0.2 });
  if (s.movingPrice) parts.push({ label: "Price vs moving price", value: clip((s.price / s.movingPrice - 1) / 0.1), weight: 0.25 });
  if (s.flowNetTao !== null && s.taoInPool > 0) parts.push({ label: "Net TAO flow", value: clip(s.flowNetTao / (s.taoInPool * 0.05)), weight: 0.2 });
  const w = parts.reduce((a, p) => a + p.weight, 0);
  const score = w ? Math.round((parts.reduce((a, p) => a + p.value * p.weight, 0) / w) * 100) : 0;
  return { score, parts };
}

export type TradeInput = { side: "buy" | "sell"; type: "market" | "limit"; amount: number; limitPrice?: number; slippage: number; expiryDays: number };
export type TradeCheck = {
  ok: boolean;
  verdict: Tone;
  headline: string;
  spot: number;
  execPrice: number; // average price of the fill if it ran now (or at the limit)
  receive: number; // alpha for a buy, TAO for a sell
  receiveUnit: "α" | "τ";
  impact: number; // fraction
  poolShare: number; // order size as a fraction of the pool side it draws on
  fillProbability: number | null; // limit orders only
  checks: Flag[];
};

/**
 * Constant-product swap against the subnet pool (TAO reserve R, alpha reserve A), fee taken from the input.
 * This matches the "move price" figures the pools report: +2% needs R·(√1.02 − 1) TAO.
 */
export function swapOut(side: "buy" | "sell", amount: number, R: number, A: number, fee: number): number {
  const x = amount * (1 - fee);
  return side === "buy" ? (A * x) / (R + x) : (R * x) / (A + x);
}

/** Probability that the price touches `level` within `days`, by the reflection principle on a driftless log walk. */
export function touchProbability(spot: number, level: number, dailySigma: number, days: number): number {
  if (spot <= 0 || level <= 0 || dailySigma <= 0 || days <= 0) return level === spot ? 1 : 0;
  const d = Math.abs(Math.log(level / spot)) / (dailySigma * Math.sqrt(days));
  return Math.min(1, 2 * (1 - normCdf(d)));
}

export function checkTrade(s: SubnetMarket, t: TradeInput, vol: number | null, structural: { score: number; level: Level }, signal: number): TradeCheck {
  const R = s.taoInPool;
  const A = s.alphaInPool;
  const spot = A > 0 ? R / A : s.price;
  const checks: Flag[] = [];
  const push = (label: string, detail: string, tone: Tone, weight = 0) => checks.push({ label, detail, tone, weight });

  if (!(t.amount > 0) || R <= 0 || A <= 0) {
    return { ok: false, verdict: "neutral", headline: R <= 0 || A <= 0 ? "This subnet has no pool to trade against." : "Enter an amount.", spot, execPrice: spot, receive: 0, receiveUnit: t.side === "buy" ? "α" : "τ", impact: 0, poolShare: 0, fillProbability: null, checks };
  }

  const out = swapOut(t.side, t.amount, R, A, s.feeRate);
  const exec = t.side === "buy" ? t.amount / out : out / t.amount;
  const impact = t.side === "buy" ? exec / spot - 1 : 1 - exec / spot;
  const poolShare = t.side === "buy" ? t.amount / R : t.amount / A;
  let worst = "ok" as Tone;
  const bump = (tone: Tone) => {
    const rank = { ok: 0, neutral: 0, warn: 1, bad: 2 } as const;
    if (rank[tone] > rank[worst]) worst = tone;
  };

  const impTone: Tone = impact > 0.05 ? "bad" : impact > Math.max(0.01, t.slippage) ? "warn" : "ok";
  push("Price impact", `${(impact * 100).toFixed(2)}% against a spot of ${spot.toPrecision(6)} τ.`, impTone);
  bump(impTone);

  if (t.type === "market") {
    const fails = impact > t.slippage;
    push("Slippage tolerance", fails ? `Impact is above your ${(t.slippage * 100).toFixed(1)}% tolerance: the swap would revert.` : `Within your ${(t.slippage * 100).toFixed(1)}% tolerance.`, fails ? "bad" : "ok");
    if (fails) bump("bad");
  }

  const shareTone: Tone = poolShare > 0.05 ? "bad" : poolShare > 0.01 ? "warn" : "ok";
  push("Size vs pool", `${(poolShare * 100).toFixed(2)}% of the ${t.side === "buy" ? "TAO" : "alpha"} side of the pool.`, shareTone);
  bump(shareTone);

  const daily = s.volume24h > 0 ? (t.side === "buy" ? t.amount : t.amount * spot) / s.volume24h : null;
  if (daily !== null) {
    const tone: Tone = daily > 0.5 ? "warn" : "ok";
    push("Size vs volume", `${(daily * 100).toFixed(1)}% of the last 24h volume.`, tone);
    bump(tone);
  }

  const sTone: Tone = structural.level === "high" ? "bad" : structural.level === "elevated" ? "warn" : "ok";
  push("Subnet structure", `Structural score ${structural.score}/100 (${structural.level} risk).`, sTone);
  bump(sTone);

  const against = t.side === "buy" ? signal < -30 : signal > 30;
  push("Market signal", `${signal > 0 ? "+" : ""}${signal} on a −100..100 scale${against ? ", against this trade" : ""}.`, against ? "warn" : "ok");
  if (against) bump("warn");

  let fillProbability: number | null = null;
  let execPrice = exec;
  let receive = out;
  if (t.type === "limit" && t.limitPrice && t.limitPrice > 0) {
    const lp = t.limitPrice;
    const marketable = t.side === "buy" ? lp >= spot : lp <= spot;
    if (marketable) {
      fillProbability = 1;
      push("Limit price", `${t.side === "buy" ? "At or above" : "At or below"} spot: it fills at once, like a market order.`, "neutral");
    } else if (vol) {
      fillProbability = touchProbability(spot, lp, vol, t.expiryDays);
      const tone: Tone = fillProbability < 0.2 ? "warn" : "ok";
      push("Fill chance", `${Math.round(fillProbability * 100)}% chance the price reaches ${lp.toPrecision(6)} τ within ${t.expiryDays}d (daily volatility ${(vol * 100).toFixed(1)}%).`, tone);
      bump(tone);
    }
    if (!marketable) {
      // The order sits until the pool price reaches the limit, then swaps from there.
      const Rl = Math.sqrt(R * A * lp);
      const Al = (R * A) / Rl;
      const o = swapOut(t.side, t.amount, Rl, Al, s.feeRate);
      receive = o;
      execPrice = t.side === "buy" ? t.amount / o : o / t.amount;
    }
  }

  const headline =
    worst === "bad" ? "High risk: read the red checks before you trade." : worst === "warn" ? "Some risk: the trade works, with caveats." : "Low risk for this size.";
  return { ok: worst !== "bad", verdict: worst, headline, spot, execPrice, receive, receiveUnit: t.side === "buy" ? "α" : "τ", impact, poolShare, fillProbability, checks };
}
