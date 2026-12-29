import assert from "node:assert/strict";
import { activity, bigSellers, governance, governanceRisk, toTakeover } from "./governance";
import { marketSubnet, type Trade } from "./taoswap";

const now = Date.parse("2026-12-29T12:00:00Z");
const t = (daysAgo: number, side: "buy" | "sell", tao: number, account = "5Owner"): Trade => ({ at: new Date(now - daysAgo * 86_400_000).toISOString(), side, tao, alpha: tao * 10, price: 0.1, account });
const pool = { taoInPool: 10_000, alphaInPool: 100_000 };
const base = { holders: [], holder_count: 1, is_contested: false, owner_conviction_pct: 100, total_supply: 1, total_locked: 1, total_locked_decaying: 0, total_locked_pct_supply: 1, threshold_alpha: 1, gate_eta_days: 0, takeover_enforced: true, unlock_half_life_days: 90 };

// Owner who clears the bar and does not sell: no deductions.
{
  const g = { takeover: toTakeover({ ...base, king: "5K", king_is_owner: true, threshold_used_pct: 150, takeover_eligible: true }), owner30d: activity([t(3, "buy", 50)], now, 30), bigSells7d: bigSellers([], "5Owner", now, 7, 100) };
  const r = governanceRisk(pool, g);
  assert.equal(r.score, 100);
  assert.equal(r.level, "low");
}

// A challenger who meets the takeover conditions, plus an owner dumping 5% of the pool: high risk.
{
  const sells = [t(2, "sell", 300), t(5, "sell", 200)];
  const g = { takeover: toTakeover({ ...base, king: "5Rival", king_is_owner: false, threshold_used_pct: 120, takeover_eligible: true }), owner30d: activity(sells, now, 30), bigSells7d: bigSellers(sells, "5Owner", now, 7, 100) };
  const r = governanceRisk(pool, g);
  assert.equal(r.level, "high");
  assert.equal(r.flags[0].label, "Takeover");
  assert.ok(r.flags.some((f) => f.label === "Owner selling" && f.tone === "bad"));
  assert.equal(g.bigSells7d.byOwner, 500);
  assert.equal(g.owner30d.net, -500);
}

// Windows: trades outside them do not count.
{
  const a = activity([t(40, "sell", 999), t(1, "sell", 10)], now, 30);
  assert.equal(a.sold, 10);
  const b = bigSellers([t(10, "sell", 500, "5X"), t(1, "sell", 50, "5Y"), t(1, "sell", 500, "5Z")], null, now, 7, 100);
  assert.equal(b.count, 1);
  assert.equal(b.sellers[0].account, "5Z");
}

// Nobody locked: flagged.
{
  const r = governanceRisk(pool, { takeover: toTakeover({ ...base, king: null, king_is_owner: null, threshold_used_pct: 0, takeover_eligible: null }), owner30d: activity([], now, 30), bigSells7d: bigSellers([], null, now, 7, 100) });
  assert.ok(r.flags.some((f) => f.label === "Ownership" && f.weight > 0));
}

// Fixture path (mock mode) for a subnet vibit depends on.
{
  const s = await marketSubnet(64);
  assert.ok(s);
  const g = await governance(s.data);
  assert.equal(g.source, "mock");
  assert.ok(g.takeover && g.takeover.king);
  assert.ok(g.score >= 0 && g.score <= 100);
}

console.log("governance ok");
