import assert from "node:assert/strict";
import { lognormalQuantile, Z } from "./quantiles";
import { positionRisk } from "./position";
import type { PriceForecast } from "../subnets/types";

const spot = 100;
const vol = 0.6;
const points = [0, 6, 12, 18, 24].map((h) => ({ t: String(h), p05: lognormalQuantile(spot, vol, h, Z.p05), p20: lognormalQuantile(spot, vol, h, Z.p20), p50: lognormalQuantile(spot, vol, h, Z.p50), p80: lognormalQuantile(spot, vol, h, Z.p80), p95: lognormalQuantile(spot, vol, h, Z.p95) }));
const fc: PriceForecast = { asset: "BTC", horizon: "24h", spot, generatedAt: "", points, volatility: vol };

const long5 = positionRisk(fc, { side: "long", entry: 100, size: 1000, leverage: 5 });
assert.ok(Math.abs(long5.liquidationPrice - 100 * (1 - (0.2 - 0.005))) < 1e-9);
const long50 = positionRisk(fc, { side: "long", entry: 100, size: 1000, leverage: 50 });
assert.ok(long50.liquidationProbability > long5.liquidationProbability, "more leverage, more liquidation risk");
assert.ok(long50.liquidationProbability <= 1);

const short5 = positionRisk(fc, { side: "short", entry: 100, size: 1000, leverage: 5 });
assert.ok(short5.liquidationPrice > 100);
assert.ok(Math.abs(short5.liquidationProbability - long5.liquidationProbability) < 0.1, "roughly symmetric for a driftless fan");

const unlev = positionRisk(fc, { side: "long", entry: 100, size: 1000, leverage: 1 });
assert.equal(unlev.liquidationProbability, 0, "an unlevered long is not liquidated");

// VaR: loss at the 5% price, on notional = margin × leverage.
const last = points[points.length - 1];
assert.ok(Math.abs(long5.var95 - (100 - last.p05) * 10 * 5) < 1e-6);
assert.ok(long5.var95 > 0);

console.log("position ok");
