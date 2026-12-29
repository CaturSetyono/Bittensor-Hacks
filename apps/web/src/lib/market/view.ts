// Service layer for the subnet market pages, the API and the MCP tools.
import { InputError } from "../service";
import { SubnetError } from "../subnets/call";
import { accountCard, isAccountKey, recordedAccount } from "../subnets/chaininsights";
import { explainGovernance, explainTrade } from "./explain";
import { governance } from "./governance";
import { checkTrade, dailyVol, marketSignal, structuralRisk, type TradeInput } from "./risk";
import { candles, MARKET_SOURCE, marketList, RESOLUTIONS, trades, type Resolution, type SubnetMarket } from "./taoswap";

export function parseNetuid(v: unknown): number {
  const n = Number(typeof v === "string" ? v.replace(/^sn/i, "") : v);
  if (!Number.isInteger(n) || n < 1 || n > 1024) throw new InputError("netuid must be a subnet number, for example 51 or SN51.");
  return n;
}

export function parseResolution(v: unknown): Resolution {
  if (v === undefined || v === null || v === "") return "1h";
  if (typeof v === "string" && v in RESOLUTIONS) return v as Resolution;
  throw new InputError(`resolution must be one of ${Object.keys(RESOLUTIONS).join(", ")}.`);
}

export type MarketRow = SubnetMarket & { rank: number; structural: number; level: "low" | "elevated" | "high"; signal: number };

/** All subnets ranked by market cap, with their structural score and market signal. */
export async function marketOverview() {
  const now = Date.now();
  const r = await marketList();
  const rows: MarketRow[] = [...r.data.subnets]
    .sort((a, b) => b.marketCap - a.marketCap)
    .map((s, i) => {
      const st = structuralRisk(s, now);
      return { ...s, rank: i + 1, structural: st.score, level: st.level, signal: marketSignal(s).score };
    });
  const sum = (f: (s: SubnetMarket) => number) => rows.reduce((a, s) => a + f(s), 0);
  const top = (f: (s: MarketRow) => number, dir: 1 | -1) =>
    rows
      .filter((s) => Number.isFinite(f(s)))
      .sort((a, b) => dir * (f(b) - f(a)))
      .slice(0, 5);
  return {
    source: r.source,
    fetchedAt: r.fetchedAt,
    provider: MARKET_SOURCE,
    taoUsd: r.data.taoUsd,
    totals: { marketCapUsd: sum((s) => s.marketCapUsd), marketCap: sum((s) => s.marketCap), fdvUsd: sum((s) => s.fdvUsd ?? 0), volume24hUsd: sum((s) => s.volume24hUsd), volume24h: sum((s) => s.volume24h), count: rows.length },
    mostTraded: top((s) => s.volume24hUsd, 1),
    gainers: top((s) => s.change24h ?? Number.NaN, 1),
    losers: top((s) => s.change24h ?? Number.NaN, -1),
    rows,
  };
}

/** One subnet: market figures, structural risk, signal, candles and recent trades. */
export async function subnetMarketView(netuid: number, res: Resolution = "1h") {
  const ov = await marketOverview();
  const row = ov.rows.find((s) => s.netuid === netuid);
  if (!row) throw new InputError(`Subnet ${netuid} is not listed.`);
  const [cs, ts] = await Promise.all([candles(netuid, res), trades(netuid)]);
  const hourly = res === "1h" ? cs : await candles(netuid, "1h");
  const vol = dailyVol(hourly.data);
  const structural = structuralRisk(row, Date.now());
  const signal = marketSignal(row);
  const R = row.taoInPool;
  const movePrice = (pct: number) => (R > 0 ? R * (Math.sqrt(1 + pct) - 1) : null);
  return {
    source: ov.source,
    fetchedAt: ov.fetchedAt,
    provider: MARKET_SOURCE,
    taoUsd: ov.taoUsd,
    subnet: row,
    structural,
    signal,
    dailyVol: vol,
    liquidity: { move2: movePrice(0.02), move5: movePrice(0.05) },
    resolution: res,
    candles: cs.data,
    trades: ts.data,
  };
}

export async function tradeCheckView(netuid: number, input: Partial<TradeInput>) {
  const side = input.side === "sell" ? "sell" : input.side === "buy" ? "buy" : null;
  if (!side) throw new InputError("side must be buy or sell.");
  const type = input.type === "limit" ? "limit" : "market";
  const amount = Number(input.amount);
  if (!(amount > 0) || amount > 1e9) throw new InputError("amount must be a positive number (TAO for a buy, alpha for a sell).");
  const slippage = input.slippage === undefined ? 0.005 : Number(input.slippage);
  if (!(slippage >= 0 && slippage <= 0.5)) throw new InputError("slippage is a fraction between 0 and 0.5, for example 0.005.");
  const expiryDays = input.expiryDays === undefined ? 7 : Number(input.expiryDays);
  if (!(expiryDays > 0 && expiryDays <= 90)) throw new InputError("expiryDays must be between 0 and 90.");
  const limitPrice = input.limitPrice === undefined ? undefined : Number(input.limitPrice);
  if (type === "limit" && !(limitPrice && limitPrice > 0)) throw new InputError("A limit order needs limitPrice in TAO per alpha.");
  const v = await subnetMarketView(netuid);
  const t: TradeInput = { side, type, amount, slippage, expiryDays, limitPrice };
  const result = checkTrade(v.subnet, t, v.dailyVol, v.structural, v.signal.score);
  const explanation = await explainTrade(v.subnet.name, netuid, t, result);
  return {
    source: v.source,
    provider: v.provider,
    netuid,
    name: v.subnet.name,
    input: t,
    result,
    explanation: { text: explanation.text, source: explanation.source },
    calls: [explanation.call],
    note: "Risk check only. vibit does not place orders.",
  };
}

/** Governance of one subnet: takeover risk from conviction locks, owner trades and large sells. */
export async function governanceView(netuid: number) {
  const ov = await marketOverview();
  const row = ov.rows.find((s) => s.netuid === netuid);
  if (!row) throw new InputError(`Subnet ${netuid} is not listed.`);
  const g = await governance(row);
  const explanation = await explainGovernance(row.name, row.netuid, g);
  return { provider: MARKET_SOURCE, subnet: { netuid: row.netuid, name: row.name, rank: row.rank, structural: row.structural, level: row.level, taoInPool: row.taoInPool }, ...g, explanation, calls: [...g.calls, explanation.call] };
}

/** The subnets vibit itself depends on, so a governance problem there is a supply-chain risk for every answer. */
export const DEPENDENCIES = [6, 8, 50, 60, 64] as const;

export async function dependencyGovernance() {
  const ov = await marketOverview();
  const rows = DEPENDENCIES.map((n) => ov.rows.find((r) => r.netuid === n)).filter((r): r is MarketRow => Boolean(r));
  const gov = await Promise.all(rows.map((r) => governance(r)));
  return rows.map((r, i) => ({ row: r, gov: gov[i] }));
}

export function parseColdkey(v: unknown): string {
  const k = typeof v === "string" ? v.trim() : "";
  if (!isAccountKey(k)) throw new InputError("coldkey must be a Bittensor account key: 48 characters of base58 starting with 5.");
  return k;
}

/** Risk card of one coldkey from Chain Insights (SN134): labels, risk labels, USD totals, outgoing flows, and the subnets it owns. */
export async function accountView(coldkey: string) {
  // A failed live read falls back to the recording (owners of the five subnets vibit runs on), and says so.
  const read = accountCard(coldkey).then(
    (r) => ({ data: r.data, call: r.call, error: null as string | null }),
    (e: unknown) => {
      if (e instanceof SubnetError) return { data: recordedAccount(coldkey), call: e.call, error: e.message };
      throw e;
    },
  );
  const [card, ov] = await Promise.all([read, marketOverview()]);
  const owns = ov.rows.filter((r) => r.owner === coldkey).map((r) => ({ netuid: r.netuid, name: r.name, structural: r.structural, level: r.level }));
  const c = card.data;
  const flags: { label: string; detail: string; tone: "ok" | "warn" | "bad" | "neutral"; weight: number }[] = [];
  if (c) {
    const high = c.riskLabels.filter((_, i) => c.riskLevels[i] === "high" || c.riskLevels[i] === "critical");
    if (high.length) flags.push({ label: "Risk label", detail: `Labelled ${high.join(", ")}.`, tone: "bad", weight: 40 });
    else if (c.riskLabels.length) flags.push({ label: "Labels", detail: `Labelled ${c.riskLabels.join(", ")} (low risk).`, tone: "ok", weight: 0 });
    else flags.push({ label: "Labels", detail: "No risk label in the graph.", tone: "neutral", weight: 0 });
    const risky = c.flows.filter((f) => f.riskLevels.some((l) => l === "high" || l === "critical"));
    if (risky.length) flags.push({ label: "Counterparties", detail: `Sent money to ${risky.length} address${risky.length === 1 ? "" : "es"} with a high-risk label.`, tone: "bad", weight: 25 });
    const ex = c.flows.filter((f) => f.labels.some((l) => /exchange|cex/i.test(l)));
    if (ex.length) flags.push({ label: "Exchanges", detail: `Sent money to ${ex.length} exchange address${ex.length === 1 ? "" : "es"}.`, tone: "warn", weight: 5 });
  }
  if (owns.length) flags.push({ label: "Subnet owner", detail: `Owns ${owns.map((o) => `SN${o.netuid}`).join(", ")}.`, tone: "neutral", weight: 0 });
  const score = Math.max(0, 100 - flags.reduce((a, f) => a + f.weight, 0));
  return { coldkey, card: c, recorded: card.error !== null && c !== null, error: card.error, owns, flags, score, level: score >= 75 ? "low" : score >= 50 ? "elevated" : "high", calls: [card.call], provider: { name: "Chain Insights", netuid: 134 } };
}
