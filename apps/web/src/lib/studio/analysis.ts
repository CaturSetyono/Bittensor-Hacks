// Chart reading for the Studio: a technical rating (moving averages and oscillators), trend state badges,
// candle patterns, support and resistance from swing points, and Heikin Ashi candles. Price and volume only:
// the UI shows these next to the subnet's own risk scores and never as advice.
import * as ta from "./indicators";
import type { Series } from "./indicators";

export type OHLCV = { open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
export type Vote = "bull" | "bear" | "neutral";
export type RatingItem = { name: string; value: number | null; vote: Vote };
export type RatingGroup = { bull: number; bear: number; neutral: number; score: number; items: RatingItem[] };
export type RatingLabel = "Strong bearish" | "Bearish" | "Neutral" | "Bullish" | "Strong bullish";
export type Rating = { score: number; label: RatingLabel; ma: RatingGroup; osc: RatingGroup };

const last = (s: Series): number | null => {
  for (let i = s.length - 1; i >= 0; i--) if (s[i] !== null && Number.isFinite(s[i])) return s[i] as number;
  return null;
};
const at = (s: Series, i: number) => (i >= 0 && i < s.length ? s[i] : null);

export const labelOf = (score: number): RatingLabel => (score <= -0.5 ? "Strong bearish" : score < -0.1 ? "Bearish" : score <= 0.1 ? "Neutral" : score < 0.5 ? "Bullish" : "Strong bullish");

function group(items: RatingItem[]): RatingGroup {
  const bull = items.filter((i) => i.vote === "bull").length;
  const bear = items.filter((i) => i.vote === "bear").length;
  const counted = items.filter((i) => i.value !== null).length;
  return { bull, bear, neutral: counted - bull - bear, score: counted ? (bull - bear) / counted : 0, items };
}

/** Stochastic %K over `n` bars, smoothed over `k` bars, and its %D. */
export function stochastic(b: OHLCV, n = 14, k = 3, d = 3): { k: Series; d: Series } {
  const hi = ta.highest(b.high, n);
  const lo = ta.lowest(b.low, n);
  const raw: Series = b.close.map((c, i) => {
    const h = hi[i];
    const l = lo[i];
    return h === null || l === null ? null : h === l ? 50 : ((c - l) / (h - l)) * 100;
  });
  const kk = ta.sma(raw, k);
  return { k: kk, d: ta.sma(kk, d) };
}

/** Commodity channel index over `n` bars of the typical price. */
export function cci(b: OHLCV, n = 20): Series {
  const tp = b.close.map((c, i) => (b.high[i] + b.low[i] + c) / 3);
  const mean = ta.sma(tp, n);
  return tp.map((v, i) => {
    const m = mean[i];
    if (m === null) return null;
    let dev = 0;
    for (let j = i - n + 1; j <= i; j++) dev += Math.abs(tp[j] - m);
    dev /= n;
    return dev === 0 ? 0 : (v - m) / (0.015 * dev);
  });
}

/**
 * Technical rating from -1 (every vote bearish) to +1 (every vote bullish).
 * Moving averages vote by where the close sits against them. Oscillators: RSI above 55 / below 45,
 * MACD against its signal, stochastic %K against %D, 10-bar momentum, CCI beyond ±100.
 * The two groups count equally; a study without enough bars does not vote.
 */
export function technicalRating(b: OHLCV): Rating {
  const c = last(b.close);
  const vsClose = (name: string, s: Series): RatingItem => {
    const v = last(s);
    return { name, value: v, vote: v === null || c === null ? "neutral" : c > v ? "bull" : c < v ? "bear" : "neutral" };
  };
  const ma = group([
    vsClose("EMA 10", ta.ema(b.close, 10)),
    vsClose("SMA 10", ta.sma(b.close, 10)),
    vsClose("EMA 20", ta.ema(b.close, 20)),
    vsClose("SMA 20", ta.sma(b.close, 20)),
    vsClose("EMA 50", ta.ema(b.close, 50)),
    vsClose("SMA 50", ta.sma(b.close, 50)),
    vsClose("VWAP", ta.vwap(b.high, b.low, b.close, b.volume)),
  ]);

  const rsi = last(ta.rsi(b.close, 14));
  const m = ta.macd(b.close, 12, 26, 9);
  const mv = last(m.macd);
  const ms = last(m.signal);
  const st = stochastic(b);
  const sk = last(st.k);
  const sd = last(st.d);
  const n = b.close.length;
  const mom = n > 10 ? b.close[n - 1] - b.close[n - 11] : null;
  const cc = last(cci(b));
  const osc = group([
    { name: "RSI 14", value: rsi, vote: rsi === null ? "neutral" : rsi > 55 ? "bull" : rsi < 45 ? "bear" : "neutral" },
    { name: "MACD 12, 26", value: mv, vote: mv === null || ms === null ? "neutral" : mv > ms ? "bull" : mv < ms ? "bear" : "neutral" },
    { name: "Stoch %K 14, 3", value: sk, vote: sk === null || sd === null ? "neutral" : sk > sd ? "bull" : sk < sd ? "bear" : "neutral" },
    { name: "Momentum 10", value: mom, vote: mom === null ? "neutral" : mom > 0 ? "bull" : mom < 0 ? "bear" : "neutral" },
    { name: "CCI 20", value: cc, vote: cc === null ? "neutral" : cc > 100 ? "bull" : cc < -100 ? "bear" : "neutral" },
  ]);
  if (mv === null || ms === null) osc.items[1].value = null;
  if (sk === null || sd === null) osc.items[2].value = null;
  const regroup = group(osc.items);
  const score = (ma.score + regroup.score) / 2;
  return { score, label: labelOf(score), ma, osc: regroup };
}

export type Badge = { key: string; label: string; value: string; tone: "ok" | "bad" | "warn" | "neutral"; dir: "up" | "down" | "flat"; hint: string };

/** Trend, momentum, volatility and volume state at the last bar. */
export function trendBadges(b: OHLCV): Badge[] {
  const out: Badge[] = [];
  const e20 = ta.ema(b.close, 20);
  const e50 = ta.ema(b.close, 50);
  const n = b.close.length;
  const a = last(e20);
  const s = last(e50);
  const slope = at(e50, n - 1) !== null && at(e50, n - 6) !== null ? ((e50[n - 1] as number) - (e50[n - 6] as number)) / (e50[n - 6] as number) : null;
  if (a !== null && s !== null) {
    const up = a > s && (slope ?? 0) >= 0;
    const down = a < s && (slope ?? 0) <= 0;
    out.push({ key: "trend", label: "Trend", value: up ? "Uptrend" : down ? "Downtrend" : "Sideways", tone: up ? "ok" : down ? "bad" : "neutral", dir: up ? "up" : down ? "down" : "flat", hint: "EMA 20 against EMA 50, and the EMA 50 slope over 5 bars" });
  }
  const r = last(ta.rsi(b.close, 14));
  if (r !== null) {
    const v = r >= 70 ? "Overbought" : r <= 30 ? "Oversold" : r > 55 ? "Bullish" : r < 45 ? "Bearish" : "Neutral";
    out.push({ key: "momentum", label: "Momentum", value: `${v} · RSI ${r.toFixed(0)}`, tone: r >= 70 || r <= 30 ? "warn" : r > 55 ? "ok" : r < 45 ? "bad" : "neutral", dir: r > 55 ? "up" : r < 45 ? "down" : "flat", hint: "RSI 14: above 70 overbought, below 30 oversold" });
  }
  const bb = ta.bollinger(b.close, 20, 2);
  const width: Series = bb.mid.map((m, i) => (m === null || bb.upper[i] === null || m === 0 ? null : ((bb.upper[i] as number) - (bb.lower[i] as number)) / m));
  const hist = width.slice(-100).filter((x): x is number => x !== null);
  const w = last(width);
  if (w !== null && hist.length >= 20) {
    const pct = hist.filter((x) => x <= w).length / hist.length;
    const v = pct <= 0.2 ? "Squeeze" : pct >= 0.8 ? "Expanding" : "Normal";
    out.push({ key: "volatility", label: "Volatility", value: `${v} · ${(w * 100).toFixed(1)}%`, tone: v === "Squeeze" ? "warn" : v === "Expanding" ? "warn" : "neutral", dir: v === "Expanding" ? "up" : v === "Squeeze" ? "down" : "flat", hint: "Bollinger band width against its last 100 bars: a squeeze often comes before a large move" });
  }
  const avg = last(ta.sma(b.volume, 20));
  const vol = b.volume[n - 1];
  if (avg && vol !== undefined) {
    const x = vol / avg;
    out.push({ key: "volume", label: "Volume", value: `${x.toFixed(1)}× avg`, tone: x >= 1.5 ? "warn" : "neutral", dir: x >= 1.2 ? "up" : x <= 0.6 ? "down" : "flat", hint: "Last bar's volume against its 20-bar average" });
  }
  return out;
}

/** 1 where EMA 20 is above EMA 50, −1 below, null before both exist. Drawn as the chart's trend background. */
export function regime(close: number[]): Series {
  const a = ta.ema(close, 20);
  const b = ta.ema(close, 50);
  return a.map((v, i) => (v === null || b[i] === null ? null : v > (b[i] as number) ? 1 : v < (b[i] as number) ? -1 : 0));
}

export type Pattern = { bar: number; name: string; dir: "up" | "down"; short: string };

/**
 * Candle patterns: bullish and bearish engulfing, hammer after a fall, shooting star after a rise.
 * A candle only counts when its range is at least half the 14-bar average range, so flat bars are ignored.
 */
export function patterns(b: OHLCV): Pattern[] {
  const n = b.close.length;
  const range = b.high.map((h, i) => h - b.low[i]);
  const avg = ta.sma(range, 14);
  const trend = ta.sma(b.close, 10);
  const out: Pattern[] = [];
  for (let i = 1; i < n; i++) {
    const ar = avg[i];
    if (ar === null || ar <= 0 || range[i] < ar * 0.5) continue;
    const [o, h, l, c] = [b.open[i], b.high[i], b.low[i], b.close[i]];
    const [po, pc] = [b.open[i - 1], b.close[i - 1]];
    const body = Math.abs(c - o);
    const upper = h - Math.max(o, c);
    const lower = Math.min(o, c) - l;
    const tr = at(trend, i - 1);
    if (pc < po && c > o && o <= pc && c >= po && body > Math.abs(pc - po)) out.push({ bar: i, name: "Bullish engulfing", dir: "up", short: "BE" });
    else if (pc > po && c < o && o >= pc && c <= po && body > Math.abs(pc - po)) out.push({ bar: i, name: "Bearish engulfing", dir: "down", short: "BE" });
    else if (body > 0 && lower >= body * 2 && upper <= body * 0.6 && tr !== null && c < tr) out.push({ bar: i, name: "Hammer", dir: "up", short: "H" });
    else if (body > 0 && upper >= body * 2 && lower <= body * 0.6 && tr !== null && c > tr) out.push({ bar: i, name: "Shooting star", dir: "down", short: "SS" });
  }
  return out;
}

export type Level = { price: number; kind: "support" | "resistance"; touches: number };

/**
 * Support and resistance from swing points: a bar is a swing high (low) when its high (low) is the extreme of
 * the `k` bars on each side. Swings within 0.6% merge. Returns the nearest two levels on each side of the close.
 */
export function levels(b: OHLCV, k = 5): Level[] {
  const n = b.close.length;
  const c = b.close[n - 1];
  if (!n || !Number.isFinite(c)) return [];
  const swings: { price: number; hi: boolean }[] = [];
  for (let i = k; i < n - k; i++) {
    let isHi = true;
    let isLo = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      // Ties count against the bar on the left only, so a flat top of two equal bars still gives one swing.
      if (j < i ? b.high[j] >= b.high[i] : b.high[j] > b.high[i]) isHi = false;
      if (j < i ? b.low[j] <= b.low[i] : b.low[j] < b.low[i]) isLo = false;
    }
    if (isHi) swings.push({ price: b.high[i], hi: true });
    if (isLo) swings.push({ price: b.low[i], hi: false });
  }
  const merged: { price: number; touches: number }[] = [];
  for (const s of swings.sort((x, y) => x.price - y.price)) {
    const m = merged[merged.length - 1];
    if (m && Math.abs(s.price - m.price) / m.price <= 0.006) {
      m.price = (m.price * m.touches + s.price) / (m.touches + 1);
      m.touches++;
    } else merged.push({ price: s.price, touches: 1 });
  }
  const res = merged.filter((m) => m.price > c).slice(0, 2).map((m) => ({ ...m, kind: "resistance" as const }));
  const sup = merged
    .filter((m) => m.price < c)
    .slice(-2)
    .reverse()
    .map((m) => ({ ...m, kind: "support" as const }));
  return [...res, ...sup];
}

/** Heikin Ashi candles: averaged bars that make the trend easier to read. */
export function heikinAshi(b: OHLCV): OHLCV {
  const n = b.close.length;
  const o: number[] = [];
  const c: number[] = [];
  const h: number[] = [];
  const l: number[] = [];
  for (let i = 0; i < n; i++) {
    const hc = (b.open[i] + b.high[i] + b.low[i] + b.close[i]) / 4;
    const ho = i === 0 ? (b.open[i] + b.close[i]) / 2 : (o[i - 1] + c[i - 1]) / 2;
    o.push(ho);
    c.push(hc);
    h.push(Math.max(b.high[i], ho, hc));
    l.push(Math.min(b.low[i], ho, hc));
  }
  return { open: o, high: h, low: l, close: c, volume: b.volume };
}
