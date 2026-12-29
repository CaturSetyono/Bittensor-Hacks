import assert from "node:assert/strict";
import listFixture from "./fixtures/subnets.json";
import { checkTrade, dailyVol, marketSignal, structuralRisk, swapOut, touchProbability } from "./risk";
import { mockCandles, taoUsdOf, toSubnet, toTrades } from "./taoswap";

const rows = listFixture.results as Parameters<typeof toSubnet>[0][];
const taoUsd = taoUsdOf(rows);
assert.ok(taoUsd > 10 && taoUsd < 10_000, "TAO price from FDV");
const sn = (id: number) => toSubnet(rows.find((r) => r.id === id)!, taoUsd);
const now = Date.parse(listFixture.captured_at);

// Constant product: moving the price +2% takes R·(√1.02 − 1) TAO (fee aside).
{
  const R = 192_850;
  const A = 1_617_244;
  const tao = R * (Math.sqrt(1.02) - 1);
  const a = swapOut("buy", tao, R, A, 0);
  const newPrice = (R + tao) / (A - a);
  assert.ok(Math.abs(newPrice / (R / A) - 1.02) < 1e-9);
  // Selling what you bought returns less than you paid once there is a fee.
  assert.ok(swapOut("sell", swapOut("buy", 100, R, A, 0.001), R + 100, A - swapOut("buy", 100, R, A, 0.001), 0.001) < 100);
}

// A large, deep subnet scores better than a new one with no miners.
{
  const big = structuralRisk(sn(51), now);
  assert.ok(big.score >= 75, `SN51 score ${big.score}`);
  const thin = structuralRisk({ ...sn(51), activeMiners: 0, top10: 0.9, nakamoto: 1, taoInPool: 500, registeredAt: new Date(now - 5 * 86_400_000).toISOString() }, now);
  assert.equal(thin.level, "high");
  assert.equal(thin.flags[0].tone, "bad");
  assert.equal(thin.score, Math.max(0, 100 - thin.flags.reduce((a, f) => a + f.weight, 0)));
}

// Signal stays in range and has a direction.
{
  const s = sn(51);
  const up = marketSignal({ ...s, change7d: 40, change30d: 60, movingPrice: s.price * 0.8, flowNetTao: s.taoInPool });
  const down = marketSignal({ ...s, change7d: -40, change30d: -60, movingPrice: s.price * 1.2, flowNetTao: -s.taoInPool });
  assert.equal(up.score, 100);
  assert.equal(down.score, -100);
}

// Touch probability: 1 at the spot, falls with distance, rises with time.
{
  assert.ok(touchProbability(1, 0.9, 0.05, 1) < touchProbability(1, 0.95, 0.05, 1));
  assert.ok(touchProbability(1, 0.9, 0.05, 7) > touchProbability(1, 0.9, 0.05, 1));
  assert.ok(Math.abs(touchProbability(1, 1, 0.05, 1) - 1) < 1e-3);
}

// Mock candles: recorded set for SN51, a walk ending at the spot for others.
{
  const c51 = mockCandles(sn(51), "1h", 168, now / 1000);
  assert.ok(c51.length > 100);
  const c = mockCandles(sn(120), "4h", 60, now / 1000);
  assert.equal(c.length, 60);
  assert.equal(c[c.length - 1].close, sn(120).price);
  const v = dailyVol(c51);
  assert.ok(v !== null && v > 0 && v < 1, `vol ${v}`);
}

// Trade check.
{
  const s = sn(51);
  const st = structuralRisk(s, now);
  const small = checkTrade(s, { side: "buy", type: "market", amount: 10, slippage: 0.005, expiryDays: 7 }, 0.04, st, 0);
  assert.equal(small.verdict, "ok");
  assert.ok(small.impact > 0 && small.impact < 0.001);
  const huge = checkTrade(s, { side: "buy", type: "market", amount: 30_000, slippage: 0.005, expiryDays: 7 }, 0.04, st, 0);
  assert.equal(huge.verdict, "bad");
  assert.equal(huge.ok, false);
  const limit = checkTrade(s, { side: "buy", type: "limit", amount: 10, limitPrice: s.taoInPool / s.alphaInPool * 0.9, slippage: 0.005, expiryDays: 7 }, 0.04, st, 0);
  assert.ok(limit.fillProbability !== null && limit.fillProbability > 0 && limit.fillProbability < 1);
  assert.ok(limit.execPrice < small.execPrice, "a lower limit buys cheaper");
  const sell = checkTrade(s, { side: "sell", type: "market", amount: 100, slippage: 0.005, expiryDays: 7 }, 0.04, st, 0);
  assert.equal(sell.receiveUnit, "τ");
  assert.ok(sell.receive > 0 && sell.receive < 100 * sell.spot);
}

// Trades: transfers dropped, rao converted.
{
  const t = toTrades([
    { timestamp: "2026-12-29T12:00:00Z", side: "buy", tao_rao: 2e9, alpha: 20e9, unit_price_rao: 1e8, operation: "swap", coldkey: "5A" },
    { timestamp: "2026-12-29T12:00:00Z", side: "sell", tao_rao: 1e9, alpha: 10e9, unit_price_rao: 1e8, operation: "transfer", coldkey: "5B" },
  ]);
  assert.equal(t.length, 1);
  assert.equal(t[0].tao, 2);
  assert.equal(t[0].price, 0.1);
}

console.log("market risk ok");
