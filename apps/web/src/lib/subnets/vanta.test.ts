import assert from "node:assert/strict";
import { consensusFrom, type ApiMinerPositions } from "./vanta";

const pos = (pair: string, lev: number, open: number, closed = false) => ({ trade_pair: [pair, pair, 0, 0, 0], is_closed_position: closed, net_leverage: lev, open_ms: open, position_type: lev > 0 ? "LONG" : "SHORT", orders: [] });
const data = {
  a: { all_time_returns: 1.2, n_positions: 2, percentage_profitable: 0.5, positions: [pos("BTCUSDC", 0.5, 1), pos("BTCUSDC", -0.3, 2)] }, // latest is short
  b: { all_time_returns: 1.1, n_positions: 1, percentage_profitable: 0.5, positions: [pos("BTCUSDC", 0.2, 5)] }, // long
  c: { all_time_returns: 0.9, n_positions: 1, percentage_profitable: 0.5, positions: [pos("BTCUSDC", 0.4, 5, true)] }, // closed = flat
  d: { all_time_returns: 1.0, n_positions: 1, percentage_profitable: 0.5, positions: [pos("ETHUSDC", 1, 5)] }, // other pair, not counted
} as unknown as ApiMinerPositions;

const c = consensusFrom(data, "BTC", true);
assert.equal(c.miners, 3);
assert.ok(Math.abs(c.long - 1 / 3) < 1e-9);
assert.ok(Math.abs(c.short - 1 / 3) < 1e-9);
assert.ok(Math.abs(c.flat - 1 / 3) < 1e-9);
assert.ok(Math.abs(c.topMinerReturn - (0.2 + 0.1 - 0.1 + 0) / 4) < 1e-9);
assert.equal(c.delayed, true);

const none = consensusFrom({}, "SOL", false);
assert.equal(none.miners, 0);
assert.equal(none.long, 0);

console.log("vanta ok");
