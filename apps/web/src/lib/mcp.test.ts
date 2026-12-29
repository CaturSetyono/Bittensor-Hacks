import assert from "node:assert/strict";
import { handleRpc, TOOLS } from "./mcp";
import { store } from "./store";

delete process.env.VIBIT_DATA;
delete process.env.VIBIT_BITSEC_WORKER_URL;
await store.reset();

const init = (await handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize" })) as { result: { serverInfo: { name: string } } };
assert.equal(init.result.serverInfo.name, "vibit-mcp");
assert.equal(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }), null);

const list = (await handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })) as { result: { tools: { name: string }[] } };
const names = list.result.tools.map((t) => t.name);
for (const n of ["predict_asset", "position_risk", "scan_contract", "get_scan", "risk_brief", "watch"]) assert.ok(names.includes(n), n);
assert.equal(names.length, TOOLS.length);

const call = async (name: string, args: unknown) => {
  const r = (await handleRpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } })) as { result: { content: { text: string }[]; isError: boolean } };
  return { isError: r.result.isError, value: r.result.isError ? r.result.content[0].text : JSON.parse(r.result.content[0].text) };
};

const p = await call("predict_asset", { asset: "btc" });
assert.equal(p.isError, false);
assert.equal(p.value.asset, "BTC");
assert.equal(p.value.forecast.points.length, 2, "fan is compacted");
assert.ok(p.value.calls.every((c: { source: string }) => c.source === "mock"));

const bad = await call("predict_asset", { asset: "DOGE" });
assert.equal(bad.isError, true);

const scan = await call("scan_contract", { name: "T", files: [{ path: "T.sol", content: "pragma solidity ^0.8.0; contract T { function f() public { selfdestruct(payable(msg.sender)); } }" }] });
assert.equal(scan.isError, false);
assert.equal(scan.value.status, "done");
const got = await call("get_scan", { id: scan.value.id });
assert.equal(got.value.id, scan.value.id);

const brief = await call("risk_brief", { target: scan.value.id });
assert.equal(brief.value.kind, "contract");
assert.ok(typeof brief.value.security.score === "number");

const ag = await call("run_agent", { id: "atlas" });
assert.equal(ag.value.agent, "atlas");
assert.equal(ag.value.decisions.length, 3);
const agents = await call("list_agents", {});
assert.equal(agents.value.length, 5);
assert.ok(agents.value.find((a: { id: string; latest: unknown }) => a.id === "atlas").latest, "latest run listed");
assert.equal((await call("run_agent", { id: "nobody" })).isError, true);

const m = await call("subnet_market", { netuid: 51 });
assert.equal(m.isError, false);
assert.equal(m.value.subnet.netuid, 51);
assert.ok(m.value.structural.score >= 0 && m.value.structural.score <= 100);
assert.equal(m.value.candles, undefined, "candles dropped");
const gv = await call("subnet_governance", { netuid: 64 });
assert.equal(gv.isError, false);
assert.ok(gv.value.score >= 0 && gv.value.score <= 100);
assert.ok(gv.value.takeover, "conviction data in the fixture");
assert.ok(gv.value.investigation?.owners.length, "Chain Insights investigation in the fixture");
assert.ok(gv.value.explanation.text.length > 20);
const owner = gv.value.investigation.owners[0].coldkey;
const ar = await call("account_risk", { coldkey: owner });
assert.equal(ar.isError, false);
assert.ok(ar.value.owns.some((o: { netuid: number }) => o.netuid === 64) || ar.value.card, "owner card");
assert.equal((await call("account_risk", { coldkey: "not-a-key" })).isError, true);
const tc = await call("subnet_trade_check", { netuid: 51, side: "buy", amount: 10 });
assert.equal(tc.isError, false);
assert.ok(tc.value.result.impact > 0);
assert.equal((await call("subnet_trade_check", { netuid: 51, side: "hold", amount: 1 })).isError, true);

const w = await call("watch", { kind: "asset", target: "eth" });
assert.equal(w.value.target, "ETH");

const unknown = (await handleRpc({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "nope" } })) as { error: { code: number } };
assert.equal(unknown.error.code, -32602);
const missing = (await handleRpc({ jsonrpc: "2.0", id: 10, method: "bogus" })) as { error: { code: number } };
assert.equal(missing.error.code, -32601);

console.log("mcp ok");
