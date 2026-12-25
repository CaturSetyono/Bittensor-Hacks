#!/usr/bin/env node
// End-to-end check against a running vibit server: every API route and the MCP endpoint.
// Usage: VIBIT_BASE_URL=http://localhost:3000 pnpm smoke   (add --live to fail when any subnet is still mock)
const base = new URL(process.env.VIBIT_BASE_URL ?? "http://localhost:3000");
const requireLive = process.argv.includes("--live");
let failed = 0;

async function check(name, path, init, verify) {
  const t = Date.now();
  try {
    const res = await fetch(new URL(path, base), { ...init, headers: { "content-type": "application/json", ...init?.headers }, signal: AbortSignal.timeout(120_000) });
    const body = await res.json();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.error ?? JSON.stringify(body).slice(0, 200)}`);
    const note = verify(body) ?? "";
    console.log(`ok   ${name} (${Date.now() - t} ms) ${note}`);
    return body;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message}`);
    return null;
  }
}

const sources = (calls) => [...new Set((calls ?? []).map((c) => `${c.subnet}:${c.source}`))].join(" ");

const subnets = await check("subnets", "/api/v1/subnets", {}, (b) => b.subnets.map((s) => `SN${s.netuid}=${s.live ? "live" : "mock"}`).join(" "));
await check("predict BTC", "/api/v1/predict?asset=BTC&horizon=24h", {}, (b) => {
  if (!b.forecast) throw new Error(b.forecastError);
  if (b.consensusError) throw new Error(`Vanta: ${b.consensusError}`);
  if (b.macro?.error) throw new Error(`Numinous: ${b.macro.error}`);
  return `signal ${b.signal.score} · ${sources(b.calls)}`;
});
await check("predict HBAR (no Synth)", "/api/v1/predict?asset=HBAR", {}, (b) => `signal ${b.signal.score} · ${sources(b.calls)}`);
await check("position", "/api/v1/position", { method: "POST", body: JSON.stringify({ asset: "ETH", side: "long", entry: 3000, size: 1000, leverage: 10 }) }, (b) => `liq ${b.risk.liquidationPrice.toFixed(2)} p=${b.risk.liquidationProbability}`);
await check("events", "/api/v1/events", {}, (b) => {
  if (b.error) throw new Error(b.error);
  if (!b.groups.length) throw new Error("no statements");
  return `${b.groups.length} statements · ${sources(b.calls)}`;
});
const scan = await check(
  "scan",
  "/api/v1/scan",
  { method: "POST", body: JSON.stringify({ name: "smoke", files: [{ path: "S.sol", content: "pragma solidity ^0.8.0;\ncontract S { function f(address o) public { require(tx.origin == o); } }" }] }) },
  (b) => `${b.engine} ${b.status} ${b.findings.length} findings`,
);
if (scan) {
  // A Bitsec scan runs asynchronously; wait up to 60 s here (real agents can take far longer).
  let final = null;
  for (let i = 0; i < 30; i++) {
    final = await check(i ? `get scan (poll ${i})` : "get scan", `/api/v1/scan/${scan.id}`, {}, (b) => b.status);
    if (!final || final.status !== "running") break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (final?.status === "failed") {
    failed++;
    console.log(`FAIL scan: ${final.error}`);
  } else if (final) console.log(`     scan ${final.status}: ${final.findings.length} findings, summary: ${(final.summary ?? "").slice(0, 80)}`);
}
await check("brief BTC", "/api/v1/brief?target=BTC", {}, (b) => {
  if (b.errors?.length) throw new Error(b.errors.join("; "));
  return `${b.risk} · narrative ${b.narrativeSource}`;
});
if (scan) await check("brief scan", `/api/v1/brief?target=${scan.id}`, {}, (b) => `security ${b.security?.score}`);
await check("calls", "/api/v1/calls?limit=5", {}, (b) => `${b.calls.length} records`);
await check("mcp tools/list", "/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }, (b) => `${b.result.tools.length} tools`);
await check("mcp risk_brief", "/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "risk_brief", arguments: { target: "ETH" } } }) }, (b) => {
  if (b.result.isError) throw new Error(b.result.content[0].text);
  return "ok";
});

if (requireLive && subnets) {
  const mock = subnets.subnets.filter((s) => !s.live).map((s) => s.name);
  if (mock.length) {
    failed++;
    console.log(`FAIL live: still mock: ${mock.join(", ")}`);
  }
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
