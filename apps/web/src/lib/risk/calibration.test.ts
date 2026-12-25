import assert from "node:assert/strict";
import type { ForecastSnapshot } from "../store";
import { settle, summarize } from "./calibration";

const H = 3_600_000;
const t0 = Date.parse("2026-12-20T00:00:00Z");
const snap = (id: string, madeH: number, spot: number, p05 = spot * 0.95, p95 = spot * 1.05): ForecastSnapshot => ({
  id, subnet: "synth", asset: "BTC", horizon: "24h", madeAt: new Date(t0 + madeH * H).toISOString(), dueAt: new Date(t0 + (madeH + 24) * H).toISOString(), spot, p05, p50: spot, p95, callId: "c",
});

const list = [snap("a", 0, 100), snap("b", 24.5, 103), snap("c", 30, 200), snap("d", 1, 100)];
const now = t0 + 60 * H;
const s = settle(list, now);
const byId = Object.fromEntries(s.map((x) => [x.id, x.realized]));
assert.equal(byId.a, 103, "uses the snapshot closest to the due time");
assert.equal(byId.d, 103, "within 60 minutes either side");
assert.ok(!("c" in byId), "no later snapshot near c's due time");
assert.deepEqual(settle(list, t0), [], "nothing due yet");

const settled = list.map((f) => (f.id in byId ? { ...f, realized: byId[f.id] } : f));
const [row] = summarize(settled);
assert.equal(row.asset, "BTC");
assert.equal(row.settled, 2);
assert.equal(row.coverage, 1, "103 is inside 95–105");
assert.ok(Math.abs((row.medianError ?? 0) - 0.03) < 1e-9);

console.log("calibration ok");
