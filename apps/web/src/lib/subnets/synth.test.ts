import assert from "node:assert/strict";
import { fanVolatility, priceForecast, synthCovers, toFan } from "./synth";

const step = (m: number) => ({ "0.005": m * 0.9, "0.05": m * 0.95, "0.2": m * 0.98, "0.35": m * 0.99, "0.5": m, "0.65": m * 1.01, "0.8": m * 1.02, "0.95": m * 1.05, "0.995": m * 1.1 });
const raw = { current_price: 100, forecast_future: { percentiles: Array.from({ length: 289 }, (_, i) => step(100 + i * 0.01)) } };
const start = new Date("2026-12-24T00:00:00Z");

const day = toFan(raw, "24h", start);
assert.equal(day.length, 25, "24h keeps one point per hour (0..24)");
assert.equal(day[1].t, "2026-12-24T01:00:00.000Z");
assert.equal(day[0].p50, 100);
const hour = toFan({ ...raw, forecast_future: { percentiles: raw.forecast_future.percentiles.slice(0, 61) } }, "1h", start);
assert.equal(hour.length, 61, "1h keeps every 5-minute step");

// Points with missing percentiles are dropped.
const broken = toFan({ current_price: 1, forecast_future: { percentiles: [{ "0.5": 1 }] } }, "1h", start);
assert.equal(broken.length, 0);

// ln(1.05/0.95) / (2 × 1.6449) over 24h, annualised.
const vol = fanVolatility(day, 24);
const expected = Math.log(1.05 / 0.95) / (2 * 1.6449) / Math.sqrt(1 / 365);
assert.ok(Math.abs(vol - expected) < 1e-3, `vol ${vol} vs ${expected}`);
assert.equal(fanVolatility([], 24), 0);

assert.ok(synthCovers("BTC"));
assert.ok(!synthCovers("HBAR"), "Synth has no HBAR");

delete process.env.VIBIT_DATA;
const f = await priceForecast("ETH", "24h");
assert.equal(f.call.source, "mock");
assert.equal(f.call.netuid, 50);
assert.equal(f.data.points.length, 25);
for (const p of f.data.points) assert.ok(p.p05 <= p.p20 && p.p20 <= p.p50 && p.p50 <= p.p80 && p.p80 <= p.p95, "bands are ordered");
const again = await priceForecast("ETH", "24h");
assert.equal(again.call.id, f.call.id, "a repeat within the TTL reuses the call");

console.log("synth ok");
