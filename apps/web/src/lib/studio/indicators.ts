// Technical indicators over a price series. Pure functions: every output has the input's length, with null
// where the window is not full yet, so series line up bar by bar with the candles.

export type Series = (number | null)[];

const isNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/** Simple moving average over `n` bars. */
export function sma(xs: Series, n: number): Series {
  const out: Series = new Array(xs.length).fill(null);
  if (n < 1) return out;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (isNum(v)) {
      sum += v;
      count++;
    }
    const drop = i >= n ? xs[i - n] : null;
    if (i >= n && isNum(drop)) {
      sum -= drop;
      count--;
    }
    if (i >= n - 1 && count === n) out[i] = sum / n;
  }
  return out;
}

/** Exponential moving average, seeded with the SMA of the first `n` values. */
export function ema(xs: Series, n: number): Series {
  const out: Series = new Array(xs.length).fill(null);
  if (n < 1) return out;
  const k = 2 / (n + 1);
  let prev: number | null = null;
  let seed = 0;
  let seen = 0;
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (!isNum(v)) continue;
    if (prev === null) {
      seed += v;
      seen++;
      if (seen === n) {
        prev = seed / n;
        out[i] = prev;
      }
      continue;
    }
    prev = v * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Population standard deviation over `n` bars. */
export function stdev(xs: Series, n: number): Series {
  const mean = sma(xs, n);
  return xs.map((_, i) => {
    const m = mean[i];
    if (!isNum(m)) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += ((xs[j] as number) - m) ** 2;
    return Math.sqrt(s / n);
  });
}

/** Relative strength index with Wilder smoothing (0..100). */
export function rsi(xs: Series, n = 14): Series {
  const out: Series = new Array(xs.length).fill(null);
  let gain = 0;
  let loss = 0;
  let steps = 0;
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1];
    const b = xs[i];
    if (!isNum(a) || !isNum(b)) continue;
    const d = b - a;
    const up = Math.max(d, 0);
    const down = Math.max(-d, 0);
    steps++;
    if (steps <= n) {
      gain += up;
      loss += down;
      if (steps < n) continue;
      gain /= n;
      loss /= n;
    } else {
      gain = (gain * (n - 1) + up) / n;
      loss = (loss * (n - 1) + down) / n;
    }
    out[i] = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

/** Bollinger bands: SMA ± k standard deviations. */
export function bollinger(xs: Series, n = 20, k = 2): { mid: Series; upper: Series; lower: Series } {
  const mid = sma(xs, n);
  const sd = stdev(xs, n);
  return {
    mid,
    upper: mid.map((m, i) => (isNum(m) && isNum(sd[i]) ? m + k * (sd[i] as number) : null)),
    lower: mid.map((m, i) => (isNum(m) && isNum(sd[i]) ? m - k * (sd[i] as number) : null)),
  };
}

/** MACD line (fast EMA − slow EMA), its signal EMA and the histogram. */
export function macd(xs: Series, fast = 12, slow = 26, signal = 9): { macd: Series; signal: Series; hist: Series } {
  const f = ema(xs, fast);
  const s = ema(xs, slow);
  const line = f.map((v, i) => (isNum(v) && isNum(s[i]) ? v - (s[i] as number) : null));
  const sig = ema(line, signal);
  return { macd: line, signal: sig, hist: line.map((v, i) => (isNum(v) && isNum(sig[i]) ? v - (sig[i] as number) : null)) };
}

/** Highest and lowest value over `n` bars. */
export function highest(xs: Series, n: number): Series {
  return xs.map((_, i) => window(xs, i, n, Math.max));
}
export function lowest(xs: Series, n: number): Series {
  return xs.map((_, i) => window(xs, i, n, Math.min));
}
function window(xs: Series, i: number, n: number, f: (...v: number[]) => number): number | null {
  if (n < 1 || i < n - 1) return null;
  const part = xs.slice(i - n + 1, i + 1);
  return part.every(isNum) ? f(...(part as number[])) : null;
}

/** Cumulative volume-weighted average price from typical price (h + l + c) / 3. */
export function vwap(high: Series, low: Series, close: Series, volume: Series): Series {
  let pv = 0;
  let v = 0;
  return close.map((c, i) => {
    const h = high[i];
    const l = low[i];
    const vol = volume[i];
    if (!isNum(c) || !isNum(h) || !isNum(l) || !isNum(vol)) return v > 0 ? pv / v : null;
    pv += ((h + l + c) / 3) * vol;
    v += vol;
    return v > 0 ? pv / v : null;
  });
}

/** True on the bar where `a` moves from at or below `b` to above it. */
export function crossover(a: Series, b: Series): Series {
  return a.map((v, i) => {
    if (i === 0) return 0;
    const [pa, pb, cb] = [a[i - 1], b[i - 1], b[i]];
    return isNum(v) && isNum(pa) && isNum(pb) && isNum(cb) && pa <= pb && v > cb ? 1 : 0;
  });
}
export function crossunder(a: Series, b: Series): Series {
  return crossover(b, a);
}
