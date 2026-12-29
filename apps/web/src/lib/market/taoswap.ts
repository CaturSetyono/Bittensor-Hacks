// Subnet token market data (alpha prices, pools, holders) from the public Taoswap API.
// Taoswap is a trading front end, not a Bittensor subnet: these reads are labelled "market data"
// and do not go through recordCall. Docs: https://docs.taoswap.org/developers/
// No key. Live when VIBIT_DATA=live, otherwise the fixtures captured on 2026-12-29.
import candleFixture from "./fixtures/candles.json";
import listFixture from "./fixtures/subnets.json";
import tradeFixture from "./fixtures/trades.json";
import { taoswapGet } from "./http";
import { dataMode } from "../subnets/registry";

const BASE = process.env.TAOSWAP_API_URL ?? "https://api.taoswap.org";
const RAO = 1e9;

type ApiSubnet = {
  id: number;
  name: string | null;
  symbol: string | null;
  registered_at: string | null;
  owner: string | null;
  price: number | null;
  moving_price: number | null;
  price_evolution_h_1: number | null;
  price_evolution_h_24: number | null;
  price_evolution_d_7: number | null;
  price_evolution_d_30: number | null;
  sparkline_7d?: number[] | null;
  market_cap: number | null;
  fdv: number | null;
  fdv_usd: number | null;
  total_supply: number | null;
  emission_percent: number | null;
  emission_evolution_d_30: number | null;
  emission_weights: { owner?: number; validator?: number; miner?: number } | null;
  root_in_pool: number | null;
  alpha_in_pool: number | null;
  active_miners: number | null;
  volume_24h: number | null;
  volume_24h_usd: number | null;
  holders_count: number | null;
  nakamoto_coefficient: number | null;
  top10_share: number | null;
  concentration_measured: boolean | null;
  swap_fee_rate: number | null;
  flow_net_tao: number | null;
  emission_is_enabled: boolean | null;
  dereg: { risk_level?: string | null; prune_rank?: number | null; is_immune?: boolean | null } | null;
  identity: { description?: string | null; url?: string | null; github?: string | null } | null;
};
type ApiCandle = { time: number; open: number; high: number; low: number; close: number; volume: number };
type ApiTrade = { timestamp: string; side: "buy" | "sell"; tao_rao: number; alpha: number; unit_price_rao: number; operation: string; coldkey: string };

export type SubnetMarket = {
  netuid: number;
  name: string;
  symbol: string;
  price: number; // TAO per alpha
  priceUsd: number;
  movingPrice: number | null;
  change1h: number | null; // percent
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  sparkline: number[];
  marketCap: number; // TAO
  marketCapUsd: number;
  fdvUsd: number | null;
  totalSupply: number | null;
  volume24h: number; // TAO
  volume24hUsd: number;
  emission: number; // percent of network emission
  emissionTrend30d: number | null;
  ownerCut: number | null; // share of subnet emission to the owner, 0..1
  taoInPool: number;
  alphaInPool: number;
  activeMiners: number | null;
  holders: number | null;
  nakamoto: number | null;
  top10: number | null; // 0..1
  concentrationMeasured: boolean;
  feeRate: number; // 0..1, approximate
  flowNetTao: number | null;
  emissionEnabled: boolean | null;
  deregRisk: string | null;
  pruneRank: number | null;
  immune: boolean;
  registeredAt: string | null;
  owner: string | null;
  description: string | null;
  url: string | null;
  github: string | null;
};
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Trade = { at: string; side: "buy" | "sell"; tao: number; alpha: number; price: number; account: string };

export type MarketSource = "live" | "mock";
export type MarketResult<T> = { data: T; source: MarketSource; fetchedAt: string };
export type MarketList = { subnets: SubnetMarket[]; taoUsd: number };

export const MARKET_SOURCE = { name: "Taoswap API", url: "https://docs.taoswap.org/developers/", note: "Market data, not a subnet" } as const;

const live = () => dataMode() === "live";
const n = (v: number | null | undefined, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function toSubnet(s: ApiSubnet, taoUsd: number): SubnetMarket {
  const price = n(s.price);
  const cap = n(s.market_cap);
  return {
    netuid: s.id,
    name: s.name?.trim() || `SN${s.id}`,
    symbol: s.symbol ?? "α",
    price,
    priceUsd: price * taoUsd,
    movingPrice: s.moving_price ?? null,
    change1h: s.price_evolution_h_1 ?? null,
    change24h: s.price_evolution_h_24 ?? null,
    change7d: s.price_evolution_d_7 ?? null,
    change30d: s.price_evolution_d_30 ?? null,
    sparkline: s.sparkline_7d ?? [],
    marketCap: cap,
    marketCapUsd: cap * taoUsd,
    fdvUsd: s.fdv_usd ?? null,
    totalSupply: s.total_supply ?? null,
    volume24h: n(s.volume_24h),
    volume24hUsd: n(s.volume_24h_usd),
    emission: n(s.emission_percent),
    emissionTrend30d: s.emission_evolution_d_30 ?? null,
    ownerCut: s.emission_weights?.owner ?? null,
    taoInPool: n(s.root_in_pool),
    alphaInPool: n(s.alpha_in_pool),
    activeMiners: s.active_miners ?? null,
    holders: s.holders_count ?? null,
    nakamoto: s.nakamoto_coefficient ?? null,
    top10: s.top10_share ?? null,
    concentrationMeasured: Boolean(s.concentration_measured),
    // swap_fee_rate is in parts of u16::MAX (33 ≈ 0.05%).
    feeRate: n(s.swap_fee_rate, 33) / 65535,
    flowNetTao: s.flow_net_tao ?? null,
    emissionEnabled: s.emission_is_enabled ?? null,
    deregRisk: s.dereg?.risk_level ?? null,
    pruneRank: s.dereg?.prune_rank ?? null,
    immune: Boolean(s.dereg?.is_immune),
    registeredAt: s.registered_at,
    owner: s.owner,
    description: s.identity?.description ?? null,
    url: s.identity?.url ?? null,
    github: s.identity?.github ?? null,
  };
}

/** TAO price in USD, from any row that has both FDV figures. */
export function taoUsdOf(rows: ApiSubnet[]): number {
  for (const r of rows) if (r.id !== 0 && r.fdv && r.fdv_usd) return r.fdv_usd / r.fdv;
  return 0;
}

const cache = globalThis as { vibitMarket?: Map<string, { at: number; value: Promise<unknown> }> };
function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  cache.vibitMarket ??= new Map();
  const m = cache.vibitMarket;
  const hit = m.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn();
  m.set(key, { at: Date.now(), value });
  value.catch(() => {
    if (m.get(key)?.value === value) m.delete(key);
  });
  return value;
}

const stamp = () => new Date().toISOString();

const lastGood = globalThis as { vibitMarketLast?: Map<string, unknown> };
/**
 * A live read that never takes the page down: on failure it returns the last good result for the key,
 * else the recorded fixture marked as mock.
 */
async function liveOr<T>(key: string, ttlMs: number, fetcher: () => Promise<MarketResult<T>>, fallback: () => Promise<MarketResult<T>> | MarketResult<T>): Promise<MarketResult<T>> {
  lastGood.vibitMarketLast ??= new Map();
  const m = lastGood.vibitMarketLast;
  try {
    const r = await cached(key, ttlMs, fetcher);
    m.set(key, r);
    return r;
  } catch (e) {
    console.warn(`taoswap ${key}: ${e instanceof Error ? e.message : String(e)}`);
    return (m.get(key) as MarketResult<T> | undefined) ?? fallback();
  }
}

function fromRows(rows: ApiSubnet[]): MarketList {
  const taoUsd = taoUsdOf(rows);
  return { taoUsd, subnets: rows.filter((r) => r.id !== 0).map((r) => toSubnet(r, taoUsd)) };
}

/** Every subnet with price, pool, emission and holder figures. Cached for a minute. */
export function marketList(): Promise<MarketResult<MarketList>> {
  const mock = (): MarketResult<MarketList> => ({ data: fromRows(listFixture.results as ApiSubnet[]), source: "mock", fetchedAt: listFixture.captured_at });
  if (!live()) return Promise.resolve(mock());
  return liveOr("list", 60_000, async () => {
    const res = await taoswapGet<{ results: ApiSubnet[] }>(`${BASE}/v2/subnets/?omit=conviction,depth`, 20_000);
    return { data: fromRows(res.results), source: "live" as const, fetchedAt: stamp() };
  }, mock);
}

export async function marketSubnet(netuid: number): Promise<MarketResult<SubnetMarket & { taoUsd: number }> | null> {
  const list = await marketList();
  const s = list.data.subnets.find((x) => x.netuid === netuid);
  return s ? { ...list, data: { ...s, taoUsd: list.data.taoUsd } } : null;
}

export const RESOLUTIONS = { "15m": "15", "1h": "60", "4h": "240", "1d": "D" } as const;
export type Resolution = keyof typeof RESOLUTIONS;
const SECONDS: Record<Resolution, number> = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };

/** Deterministic noise so mock candles look the same on every load. */
function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Mock candles: the recorded hourly set when there is one, else a walk through the 7-day sparkline. */
export function mockCandles(s: Pick<SubnetMarket, "netuid" | "price" | "sparkline" | "volume24h">, res: Resolution, limit: number, endSec: number): Candle[] {
  const rec = (candleFixture as Record<string, number[][]>)[String(s.netuid)];
  if (rec && res === "1h") return rec.slice(-limit).map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }));
  const step = SECONDS[res];
  const r = rand(s.netuid * 97 + step);
  const pts = s.sparkline.length > 1 ? s.sparkline : [s.price, s.price];
  const span = 7 * 86400;
  const out: Candle[] = [];
  let prev = pts[0];
  const start = Math.floor(endSec / step) * step - (limit - 1) * step;
  for (let i = 0; i < limit; i++) {
    const t = start + i * step;
    const pos = Math.min(1, Math.max(0, 1 - (endSec - t) / span)) * (pts.length - 1);
    const lo = Math.floor(pos);
    const base = pts[lo] + (pts[Math.min(pts.length - 1, lo + 1)] - pts[lo]) * (pos - lo);
    const close = base * (1 + (r() - 0.5) * 0.012);
    const open = prev;
    const high = Math.max(open, close) * (1 + r() * 0.006);
    const low = Math.min(open, close) * (1 - r() * 0.006);
    out.push({ time: t, open, high, low, close, volume: (s.volume24h / (86400 / step)) * (0.4 + r() * 1.2) });
    prev = close;
  }
  if (out.length) out[out.length - 1].close = s.price;
  return out;
}

export async function candles(netuid: number, res: Resolution = "1h", limit = 168): Promise<MarketResult<Candle[]>> {
  const mock = async (): Promise<MarketResult<Candle[]>> => {
    const s = await marketSubnet(netuid);
    if (!s) return { data: [], source: "mock", fetchedAt: listFixture.captured_at };
    const end = s.source === "live" ? Math.floor(Date.parse(s.fetchedAt) / 1000) : Math.floor(Date.parse(listFixture.captured_at) / 1000);
    return { data: mockCandles(s.data, res, limit, end), source: "mock", fetchedAt: listFixture.captured_at };
  };
  if (!live()) return mock();
  return liveOr(`candles:${netuid}:${res}:${limit}`, 60_000, async () => {
    const r = await taoswapGet<{ results: ApiCandle[] }>(`${BASE}/subnet-price-history/?netuid=${netuid}&resolution=${RESOLUTIONS[res]}&limit=${limit}`);
    return { data: r.results.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })), source: "live" as const, fetchedAt: stamp() };
  }, mock);
}

export function toTrades(list: ApiTrade[]): Trade[] {
  return list
    .filter((t) => (t.side === "buy" || t.side === "sell") && t.operation !== "transfer" && t.alpha > 0)
    .map((t) => ({ at: t.timestamp, side: t.side, tao: t.tao_rao / RAO, alpha: t.alpha / RAO, price: t.unit_price_rao / RAO, account: t.coldkey }));
}

function mockTrades(netuid: number, price: number, volume24h: number): Trade[] {
  const r = rand(netuid * 131);
  const end = Date.parse(listFixture.captured_at);
  return Array.from({ length: 30 }, (_, i) => {
    const side = r() > 0.5 ? "buy" : "sell";
    const tao = Math.max(0.05, (volume24h / 400) * r() * 3);
    const p = price * (1 + (r() - 0.5) * 0.01);
    return { at: new Date(end - i * 7 * 60_000 - r() * 60_000).toISOString(), side, tao, alpha: tao / p, price: p, account: "5Mock" + String(netuid * 1000 + i).padStart(6, "0") };
  });
}

export async function trades(netuid: number, limit = 40): Promise<MarketResult<Trade[]>> {
  const mock = async (): Promise<MarketResult<Trade[]>> => {
    const rec = (tradeFixture as Record<string, ApiTrade[]>)[String(netuid)];
    if (rec) return { data: toTrades(rec).slice(0, limit), source: "mock", fetchedAt: listFixture.captured_at };
    const s = await marketSubnet(netuid);
    return { data: s ? mockTrades(netuid, s.data.price, s.data.volume24h) : [], source: "mock", fetchedAt: listFixture.captured_at };
  };
  if (!live()) return mock();
  return liveOr(`trades:${netuid}:${limit}`, 20_000, async () => {
    const r = await taoswapGet<{ results: ApiTrade[] }>(`${BASE}/trades/?netuid=${netuid}&limit=${limit}`);
    return { data: toTrades(r.results), source: "live" as const, fetchedAt: stamp() };
  }, mock);
}

const logoCache = globalThis as { vibitLogos?: Map<number, { at: number; body: ArrayBuffer | null; type: string }> };

/**
 * A subnet's own logo (from its on-chain identity, served by the Taoswap API), proxied so the CSP can stay img-src 'self'.
 * Returns null when the subnet has none; the UI then shows a monogram. Cached for a day.
 */
export async function subnetLogo(netuid: number): Promise<{ body: ArrayBuffer; type: string } | null> {
  logoCache.vibitLogos ??= new Map();
  const m = logoCache.vibitLogos;
  const hit = m.get(netuid);
  if (hit && Date.now() - hit.at < 86_400_000) return hit.body ? { body: hit.body, type: hit.type } : null;
  try {
    const res = await fetch(`${BASE}/static/identities/thumbs/subnets/${netuid}.png.webp`, { signal: AbortSignal.timeout(8_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) {
      m.set(netuid, { at: Date.now(), body: null, type: "" });
      return null;
    }
    const body = await res.arrayBuffer();
    if (body.byteLength > 512_000) return null;
    m.set(netuid, { at: Date.now(), body, type });
    return { body, type };
  } catch {
    return null; // network error: not cached, try again next time
  }
}
