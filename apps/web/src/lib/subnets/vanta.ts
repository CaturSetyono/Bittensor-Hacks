// SN8 Vanta (Taoshi): miners' positions on simulated capital.
// Docs: https://github.com/taoshidev/vanta-network/blob/main/docs/validator_rest_server.md
// Auth "Authorization: Bearer <key>". Tier 0 is delayed 24 hours.
import { getJson, memo, recordCall } from "./call";
import { mockConsensus, type Asset } from "./mock-market";
import { isLive } from "./registry";
import type { MinerConsensus, Result } from "./types";

const BASE = process.env.VANTA_API_URL ?? "https://validator.mainnet.vantatrading.io";
const TIER = Number(process.env.VANTA_TIER ?? 0);

type ApiOrder = { leverage: number; order_type: string; processed_ms: number };
type ApiPosition = {
  trade_pair: [string, string, number, number, number] | string[];
  is_closed_position: boolean;
  net_leverage: number;
  open_ms: number;
  close_ms?: number;
  position_type: "LONG" | "SHORT" | "FLAT";
  orders: ApiOrder[];
};
type ApiMiner = { all_time_returns: number; n_positions: number; percentage_profitable: number; positions: ApiPosition[] };
export type ApiMinerPositions = Record<string, ApiMiner>;

export const tradePairOf = (asset: Asset) => `${asset}USDC`;

/**
 * For each miner, the newest position on the pair decides its stance: an open position with positive
 * net leverage is long, negative is short, and a closed or zero position is flat. Miners with no
 * position on the pair are not counted.
 */
export function consensusFrom(data: ApiMinerPositions, asset: Asset, delayed: boolean): MinerConsensus {
  const pair = tradePairOf(asset);
  let long = 0;
  let short = 0;
  let flat = 0;
  const returns: number[] = [];
  for (const miner of Object.values(data)) {
    const onPair = (miner.positions ?? []).filter((p) => p.trade_pair?.[0] === pair).sort((a, b) => b.open_ms - a.open_ms);
    if (Number.isFinite(miner.all_time_returns)) returns.push(miner.all_time_returns - 1);
    const latest = onPair[0];
    if (!latest) continue;
    if (latest.is_closed_position || latest.net_leverage === 0) flat++;
    else if (latest.net_leverage > 0) long++;
    else short++;
  }
  const counted = long + short + flat;
  const top = returns.sort((a, b) => b - a).slice(0, 10);
  return {
    asset,
    long: counted ? long / counted : 0,
    short: counted ? short / counted : 0,
    flat: counted ? flat / counted : 0,
    miners: counted,
    topMinerReturn: top.length ? top.reduce((s, x) => s + x, 0) / top.length : 0,
    asOf: new Date().toISOString(),
    delayed,
  };
}

/** One positions download serves every asset for 10 minutes; the response covers all miners and pairs. */
const raw = globalThis as { vibitVanta?: { at: number; value: Promise<ApiMinerPositions> } };
function allPositions(endpoint: string): Promise<ApiMinerPositions> {
  if (raw.vibitVanta && Date.now() - raw.vibitVanta.at < 10 * 60_000) return raw.vibitVanta.value;
  const value = getJson<ApiMinerPositions>(endpoint, { headers: { Authorization: `Bearer ${process.env.VANTA_API_KEY}` }, timeoutMs: 30_000 });
  raw.vibitVanta = { at: Date.now(), value };
  value.catch(() => {
    if (raw.vibitVanta?.value === value) raw.vibitVanta = undefined;
  });
  return value;
}

export async function minerConsensus(asset: Asset): Promise<Result<MinerConsensus>> {
  const live = isLive("vanta");
  const endpoint = `${BASE}/miner-positions?tier=${TIER}`;
  return memo(`vanta:${asset}:${live}`, 10 * 60_000, () => recordCall({ subnet: "vanta", operation: "miner_positions", endpoint, input: { asset, tier: TIER }, source: live ? "live" : "mock" }, async () => {
    if (!live) {
      const hour = Math.floor(Date.now() / 3_600_000);
      return { asset, ...mockConsensus(asset, hour), asOf: new Date().toISOString(), delayed: true };
    }
    return consensusFrom(await allPositions(endpoint), asset, TIER === 0);
  }));
}
