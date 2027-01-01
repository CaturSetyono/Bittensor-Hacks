import assert from "node:assert/strict";
import { bollinger, crossover, ema, macd, rsi, sma } from "./indicators";
import { EXAMPLES, parse, run, ScriptError, type Bars } from "./script";
import { heikinAshi, labelOf, levels, patterns, regime, technicalRating, trendBadges, type OHLCV } from "./analysis";

const near = (a: number | null, b: number, eps = 1e-9) => assert.ok(a !== null && Math.abs(a - b) < eps, `${a} != ${b}`);

// Indicators
assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
const e = ema([1, 2, 3, 4, 5], 3);
assert.deepEqual(e.slice(0, 2), [null, null]);
near(e[2], 2);
near(e[3], 3);
near(e[4], 4);
assert.deepEqual(rsi([1, 2, 3, 4, 5, 6], 3).slice(3), [100, 100, 100]);
assert.deepEqual(rsi([6, 5, 4, 3, 2, 1], 3).slice(3), [0, 0, 0]);
const bb = bollinger([2, 2, 2, 2], 2, 2);
near(bb.upper[3], 2);
near(bb.lower[3], 2);
assert.deepEqual(crossover([1, 2, 3], [2, 2, 2]), [0, 0, 1]);
assert.equal(macd([1, 2, 3], 2, 3, 2).macd.length, 3);

// Script
const close = Array.from({ length: 60 }, (_, i) => 10 + Math.sin(i / 4) * 2);
const bars: Bars = { time: close.map((_, i) => i * 3600), open: close, high: close.map((c) => c + 0.1), low: close.map((c) => c - 0.1), close, volume: close.map(() => 5) };

const r = run('f = ema(close, 3)\nplot(f, "fast")\nplot(close[1] - close, "delta", "#fff", "D")\nsignal(crossover(close, sma(close, 5)), "x")', bars);
assert.equal(r.plots.length, 2);
assert.equal(r.plots[0].pane, "price");
assert.equal(r.plots[1].pane, "D");
assert.equal(r.plots[1].values[0], null);
near(r.plots[1].values[1], close[0] - close[1]);
assert.ok(r.markers[0].bars.length > 0);
assert.deepEqual(r.vars, ["f"]);

// Operators, precedence, ternary and subnet facts
const t = run('x = 1 + 2 * 3 > 6 and not 0 ? 5 : 7\nplot(x + subnet.score, "x")', bars, { score: 10 });
assert.equal(t.plots[0].values[0], 15);
const unknown = run('plot(subnet.score * close, "x")', bars, { score: null });
assert.equal(unknown.plots[0].values[0], null);

// Every example runs
for (const ex of EXAMPLES) assert.doesNotThrow(() => run(ex.code, bars, { structural: 70, governance: 80 }), ex.name);

// Errors carry the line and never run anything but the language
const fails = (src: string, re: RegExp) => assert.throws(() => run(src, bars), (err: unknown) => err instanceof ScriptError && re.test(err.message));
fails("plot(close", /Line 1: Expected "\)"/);
fails('\nsma(close, 0)', /Line 2: Length/);
fails("foo(1)", /Unknown function/);
fails("close = 1", /cannot be assigned/);
fails("x = constructor", /Unknown name/);
fails('x = "a" + 1', /must be a number/);
fails("x = subnet.nope", /Unknown subnet fact/);
fails("x = 1 @ 2", /Unexpected character/);
assert.throws(() => parse("x = 1\n".repeat(300)), /More than/);
assert.throws(() => parse("a".repeat(7000)), /longer than/);

// Analysis: a steady rise rates bullish, a steady fall bearish
const mk = (f: (i: number) => number, len = 120): OHLCV => {
  const c = Array.from({ length: len }, (_, i) => f(i));
  return { open: c.map((v, i) => (i ? c[i - 1] : v)), high: c.map((v, i) => Math.max(v, i ? c[i - 1] : v) + 0.05), low: c.map((v, i) => Math.min(v, i ? c[i - 1] : v) - 0.05), close: c, volume: c.map(() => 10) };
};
const upR = technicalRating(mk((i) => 10 + i * 0.1 + Math.sin(i) * 0.05));
assert.ok(upR.score > 0.5, `rise rated ${upR.score}`);
assert.equal(upR.label, "Strong bullish");
const downR = technicalRating(mk((i) => 30 - i * 0.1 + Math.sin(i) * 0.05));
assert.ok(downR.score < -0.5, `fall rated ${downR.score}`);
assert.equal(technicalRating(mk(() => 10, 5)).label, "Neutral");
assert.equal(labelOf(0.3), "Bullish");
assert.equal(trendBadges(mk((i) => 10 + i * 0.1)).find((x) => x.key === "trend")?.value, "Uptrend");
const reg = regime(mk((i) => 10 + i * 0.1).close);
assert.equal(reg[0], null);
assert.equal(reg[119], 1);

// Bullish engulfing on the last bar
const pb: OHLCV = { open: [], high: [], low: [], close: [], volume: [] };
for (let i = 0; i < 20; i++) {
  const o = 10 - i * 0.02;
  pb.open.push(o); pb.close.push(o - 0.3); pb.high.push(o + 0.05); pb.low.push(o - 0.35); pb.volume.push(1);
}
const lo = pb.close[19];
pb.open.push(lo - 0.05); pb.close.push(pb.open[19] + 0.1); pb.high.push(pb.open[19] + 0.15); pb.low.push(lo - 0.1); pb.volume.push(1);
assert.deepEqual(patterns(pb).at(-1), { bar: 20, name: "Bullish engulfing", dir: "up", short: "BE" });

// Swing levels sit on both sides of the close
const wave = mk((i) => 10 + Math.sin(i / 5) * 2, 80);
const lv = levels(wave);
const lastClose = wave.close[79];
assert.ok(lv.some((l) => l.kind === "resistance" && l.price > lastClose));
assert.ok(lv.some((l) => l.kind === "support" && l.price < lastClose));
const ha = heikinAshi(wave);
near(ha.close[3], (wave.open[3] + wave.high[3] + wave.low[3] + wave.close[3]) / 4);

console.log("studio ok");
