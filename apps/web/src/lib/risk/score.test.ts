import assert from "node:assert/strict";
import type { Finding, PriceForecast } from "../subnets/types";
import { eventPressure, isConflict, marketSignal, riskLevel, securityScore } from "./score";

const fc = (spot: number, median: number): PriceForecast => ({ asset: "BTC", horizon: "24h", spot, generatedAt: "", volatility: 0.5, points: [{ t: "", p05: spot, p20: spot, p50: spot, p80: spot, p95: spot }, { t: "", p05: median * 0.9, p20: median, p50: median, p80: median, p95: median * 1.1 }] });
const cons = (long: number, short: number) => ({ asset: "BTC", long, short, flat: 1 - long - short, miners: 10, topMinerReturn: 0, asOf: "", delayed: true });

// A 2% expected rise is +100 on the Synth part.
const up = marketSignal({ forecast: fc(100, 102) });
assert.equal(up.score, 100);
assert.equal(up.parts.length, 1);
assert.equal(marketSignal({ forecast: fc(100, 97) }).score, -100, "capped");

// Weights renormalise over the parts present: 0.5 × 100 + 0.3 × (−100) over 0.8.
const mixed = marketSignal({ forecast: fc(100, 102), consensus: cons(0, 0.5) });
assert.equal(mixed.score, Math.round((0.5 * 100 + 0.3 * -100) / 0.8));
assert.equal(marketSignal({}).score, 0);
assert.ok(marketSignal({ eventPressure: 1 }).score < 0, "event pressure pushes down");

assert.ok(isConflict("MILITARY_CONFLICT") || isConflict("ATTACKS") || isConflict("SANCTIONS"));
assert.ok(!isConflict("PARTNERS_WITH"));
assert.ok(!isConflict("HALTS_STRIKES") && !isConflict("LIFTS_SANCTIONS"), "de-escalation is not conflict");
assert.ok(isConflict("IMPOSES_SANCTIONS"));
assert.ok(!isConflict(null));
assert.equal(eventPressure([]), null);

const f = (severity: Finding["severity"]): Finding => ({ id: severity, title: "", severity, description: "", file: "A.sol", line: null, recommendation: "" });
assert.equal(securityScore([]).score, 100);
assert.equal(securityScore([f("high"), f("medium")]).score, 72);
assert.equal(securityScore([f("critical"), f("critical"), f("critical")]).score, 0, "floored at 0");
assert.equal(securityScore([f("high"), f("info")]).counts.high, 1);

assert.equal(riskLevel({}), "low");
assert.equal(riskLevel({ volatility: 1.2 }), "elevated");
assert.equal(riskLevel({ security: 20 }), "high");
assert.equal(riskLevel({ volatility: 2 }), "high");

console.log("score ok");
