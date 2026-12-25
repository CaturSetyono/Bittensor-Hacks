import assert from "node:assert/strict";
import { eventForecasts, groupEvents, probabilityOf, rounds } from "./numinous";

// The last bucket is "does not happen before the horizon".
assert.equal(probabilityOf([0.1, 0.2, 0.7]), 0.3);
assert.equal(probabilityOf([1]), 0);
assert.equal(probabilityOf([]), 0);
assert.equal(probabilityOf([0.5, -0.2]), 1, "clamped to [0, 1]");

delete process.env.VIBIT_DATA;
const r = await rounds(3);
assert.equal(r.call.source, "mock");
assert.ok(r.data.length > 0 && r.data.length <= 3);

const ev = await eventForecasts({ limit: 500 });
assert.ok(ev.data.round, "fixture has a round with forecasts");
assert.ok(ev.data.events.length > 0);
for (const e of ev.data.events) assert.ok(e.probability >= 0 && e.probability <= 1);

const groups = groupEvents(ev.data.events);
assert.ok(groups.length > 0 && groups.length <= ev.data.events.length);
const g = groups[0];
const members = ev.data.events.filter((e) => e.entity === g.entity && e.relation === g.relation && e.counterparty === g.counterparty && e.place === g.place);
assert.equal(g.miners, members.length, "group counts its miners");
assert.ok(!("sum" in g), "internal sum is dropped");

const iran = await eventForecasts({ entity: "iran", limit: 500 });
for (const e of iran.data.events) assert.ok(`${e.entity} ${e.counterparty}`.toLowerCase().includes("iran"));

console.log("numinous ok");
