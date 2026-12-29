import assert from "node:assert/strict";
import { addressOf, hashMessage, personalSign, proofMessage, recoverAddress, walletProof } from "./cia-proof";
import { accountCard, investigateSubnet, isAccountKey, parseOwnerReads, parseSubnetReads } from "./chaininsights";
import { activity, bigSellers, governanceRisk } from "../market/governance";

// EIP-191: Hardhat account #0 and the well-known hash of "hello world".
const KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
assert.equal(addressOf(KEY), "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266");
assert.equal(Buffer.from(hashMessage("hello world")).toString("hex"), "d9eba16ed0ecae432b71fe008c98cc872bb4cc214d3220a36f365326cf807d68");
const sig = personalSign(proofMessage("mcp.chain-insights.ai", 1798560000), KEY);
assert.equal(sig.length, 130);
assert.equal(recoverAddress(proofMessage("mcp.chain-insights.ai", 1798560000), sig), addressOf(KEY));
const proof = walletProof(KEY, "mcp.chain-insights.ai", new Date(1798560000_000));
assert.match(proof, /^v1;0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266;1798560000;[0-9a-f]{130}$/);
assert.throws(() => walletProof("0x1234", "mcp.chain-insights.ai"), /CHAIN_INSIGHTS_SIGNING_KEY/);

// Only real account keys reach a query.
assert.ok(isAccountKey("5CedZqnMRZRLQ6M3kpuV8xQJQRNXtnhJxWnuQzCrmNgvpqTP"));
assert.ok(!isAccountKey('5Ced"}) RETURN 1 //'));
await assert.rejects(() => accountCard('x") DETACH DELETE a //'), /Not a Bittensor account key/);

// Parsing: failed or missing sections are listed in notRead, never read as zero.
{
  const owner = "5CedZqnMRZRLQ6M3kpuV8xQJQRNXtnhJxWnuQzCrmNgvpqTP";
  const answers = new Map([
    ["owner", { id: "owner", ok: true, results: [{ coldkey: owner, labels: ["Address", "Coldkey", "SubnetOwner"], risk_labels: ["SubnetOwner"], risk_levels: ["low"] }] }],
    ["summary", { id: "summary", ok: true, results: [{ summary: { buy_tao: "10.5", sell_tao: "4", buys: 3, sells: 2, open: "0.1", close: "0.12", high: null, low: "0.09" } }] }],
    ["wallets", { id: "wallets", ok: false, error: "timeout" }],
  ]);
  const r = parseSubnetReads(answers);
  assert.deepEqual(r.owners[0].labels, ["Coldkey", "SubnetOwner"]);
  assert.equal(r.summary?.buyTao, 10.5);
  assert.equal(r.summary?.high, null);
  assert.deepEqual(r.notRead, ["wallets", "sandwiches"]);
  const o = parseOwnerReads(new Map([["trades0", { ok: true, results: [{ block_timestamp: 1798000000000, side: "sell", tao: "-12", alpha: "100", hotkey: null }, { side: "transfer", tao: 1 }] }]]), [owner]);
  assert.equal(o.ownerTrades.length, 1);
  assert.equal(o.ownerTrades[0].tao, 12);
  assert.deepEqual(o.notRead, ["flows0"]);
}

// Mock mode: the recorded investigation of the subnets vibit depends on.
{
  const r = await investigateSubnet(64);
  assert.ok(r.data, "SN64 in the fixture");
  assert.match(r.data.subnet, /^subnet:64@\d+$/);
  assert.ok(r.data.owners.length >= 1);
  assert.ok(r.calls.length >= 2 && r.calls.every((c) => c.subnet === "chaininsights" && c.netuid === 134 && c.source === "mock"));
  assert.equal((await investigateSubnet(99999)).data, null);
}

// Scoring: a high-risk owner label and many sandwiches cost points; a clean graph costs none.
{
  const pool = { taoInPool: 10_000, alphaInPool: 100_000 };
  const now = Date.parse("2026-12-29T12:00:00Z");
  const g = { takeover: null, owner30d: activity([], now, 30), bigSells7d: bigSellers([], null, now, 7, 100) };
  const inv = (over: object) => ({ netuid: 1, subnet: "subnet:1@1", registeredHeight: 1, window: { start: "", end: "", hours: 168 }, ownerWindowDays: 7, owners: [], summary: null, wallets: [], sandwiches: [], ownerTrades: [], ownerFlows: [], notRead: [], unitsBilled: 0, ...over });
  const clean = governanceRisk(pool, { ...g, investigation: inv({}) } as never);
  const bad = governanceRisk(pool, {
    ...g,
    investigation: inv({
      owners: [{ coldkey: "5A", labels: ["Coldkey"], riskLabels: ["Phishing"], riskLevels: ["high"] }],
      sandwiches: Array.from({ length: 10 }, (_, i) => ({ actor: "5S", at: "", block: i, profitTao: 1, victimTao: 100, victims: 1, shape: "sandwich" })),
    }),
  } as never);
  assert.equal(clean.score - bad.score, 35);
  assert.ok(bad.flags.some((f) => f.label === "Owner label" && f.tone === "bad"));
}

console.log("chain insights ok");
