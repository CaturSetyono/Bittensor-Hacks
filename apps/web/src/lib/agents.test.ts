import assert from "node:assert/strict";
import { AGENTS, ensureFresh, latestRuns, runAgent, runAll } from "./agents";
import { store } from "./store";

delete process.env.VIBIT_DATA;
delete process.env.VIBIT_BITSEC_WORKER_URL;
await store.reset();

assert.deepEqual(AGENTS.map((a) => a.id).sort(), ["atlas", "lumen", "nimbus", "quill", "vibit"]);
for (const a of AGENTS) assert.ok(a.rules.length && a.subnets.length, `${a.id} has rules and subnets`);

const atlas = await runAgent("atlas");
assert.equal(atlas.decisions.length, 3);
for (const d of atlas.decisions) assert.ok(["risk-on", "risk-off", "neutral"].includes(d.action), d.action);
assert.ok(atlas.callIds.length > 0, "provenance kept");
for (const id of atlas.callIds) assert.ok(await store.call(id), "call ids point at stored calls");

const nimbus = await runAgent("nimbus");
assert.equal(nimbus.decisions.length, 3);
for (const d of nimbus.decisions) assert.ok(["hold", "watch", "reduce", "close"].includes(d.action), `${d.target}: ${d.action} ${d.reason}`);

const lumen = await runAgent("lumen");
assert.equal(lumen.decisions.length, 4);
for (const d of lumen.decisions) assert.ok(["alert", "monitor", "quiet"].includes(d.action));

// First run with no scans: quill scans the sample vault, which has serious findings.
const quill = await runAgent("quill");
assert.equal((await store.scans()).length, 1);
const contracts = quill.decisions.filter((d) => d.href?.startsWith("/security/"));
assert.equal(contracts.length, 1);
assert.ok(["block", "caution"].includes(contracts[0].action), contracts[0].reason);
const subnets = quill.decisions.filter((d) => d.href?.startsWith("/market/"));
assert.equal(subnets.length, 5, "one governance verdict per subnet vibit depends on");
await runAgent("quill");
assert.equal((await store.scans()).length, 1, "it does not rescan on later runs");

const coord = await runAgent("vibit");
assert.equal(coord.decisions.length, 4, "one line per specialist");
assert.equal(coord.summarySource, "template");
assert.ok(coord.summary.includes("quill"), "the flagged contract is in the briefing");

const all = await runAll();
assert.equal(all.length, 5);
assert.equal(all[4].agent, "vibit", "coordinator runs last");
const latest = await latestRuns();
assert.equal(latest.atlas?.id, all.find((r) => r.agent === "atlas")?.id);

const before = (await store.agentRuns({ limit: 500 })).length;
await ensureFresh();
assert.equal((await store.agentRuns({ limit: 500 })).length, before, "fresh runs are not repeated");

console.log("agents ok");
