// Governance risk of a subnet: who can take its ownership (conviction locks) and whether the owner
// or large holders are selling. Data from the public Taoswap API (not a subnet); fixtures in mock mode.
// Conviction: the hotkey with the most locked conviction (the "king") takes the subnet over once the
// takeover conditions hold (age and threshold). See the Conviction schema at https://api.taoswap.org/schema/
import fixture from "./fixtures/governance.json";
import { taoswapGet } from "./http";
import { investigateSubnet, recordedInvestigation, type SubnetInvestigation } from "../subnets/chaininsights";
import { dataMode } from "../subnets/registry";
import type { CallRecord } from "../subnets/types";
import type { Flag, Level, Tone } from "./risk";
import { levelOf } from "./risk";
import { toTrades, type MarketSource, type SubnetMarket, type Trade } from "./taoswap";

const BASE = process.env.TAOSWAP_API_URL ?? "https://api.taoswap.org";

type ApiTrade = Parameters<typeof toTrades>[0][number];
type ApiHolder = { hotkey: string; conviction_pct: number | null; locked: number | null; is_king: boolean; lockers?: { coldkey: string; locked: number }[] };
type ApiConviction = {
  king: string | null;
  holder_count: number | null;
  is_contested: boolean | null;
  owner_conviction_pct: number | null;
  total_supply: number | null;
  total_locked: number | null;
  total_locked_decaying: number | null;
  total_locked_pct_supply: number | null;
  threshold_alpha: number | null;
  threshold_used_pct: number | null;
  gate_eta_days: number | null;
  takeover_eligible: boolean | null;
  king_is_owner: boolean | null;
  takeover_enforced: boolean | null;
  unlock_half_life_days: number | null;
  holders?: ApiHolder[];
};
type Fixture = Record<string, { owner: string | null; conviction: ApiConviction; owner_trades: ApiTrade[]; big_sells: ApiTrade[] }>;

export type Takeover = {
  king: string | null;
  kingIsOwner: boolean | null;
  contested: boolean;
  lockers: number;
  thresholdUsedPct: number | null; // the king's conviction against the bar; ≥100 clears it
  eligible: boolean | null;
  enforced: boolean | null;
  etaDays: number | null;
  kingShare: number | null; // percent of all conviction held by the king
  challengerShare: number | null; // percent held by the largest hotkey that is not the king
  lockedPctSupply: number | null;
  unlocking: number | null; // alpha in decaying locks
  unlockHalfLifeDays: number | null;
};
export type Activity = {
  windowDays: number;
  sold: number; // TAO
  bought: number;
  net: number; // bought − sold
  sells: number;
  largestSell: Trade | null;
  trades: Trade[];
};
export type Governance = {
  netuid: number;
  source: MarketSource;
  fetchedAt: string;
  owner: string | null;
  takeover: Takeover | null;
  owner30d: Activity;
  bigSells7d: { minTao: number; total: number; count: number; byOwner: number; sellers: { account: string; tao: number; count: number; isOwner: boolean }[]; trades: Trade[] };
  /** SN134 Chain Insights reads for the same subnet, or null when the graph could not be read. */
  investigation: SubnetInvestigation | null;
  /** True when a live read failed and `investigation` is the recording from 29 Dec 2026 instead. */
  investigationRecorded: boolean;
  investigationError: string | null;
  calls: CallRecord[];
  score: number;
  level: Level;
  flags: Flag[];
};

export function toTakeover(c: ApiConviction | null | undefined): Takeover | null {
  if (!c) return null;
  const hs = c.holders ?? [];
  const challenger = hs.filter((h) => !h.is_king).sort((a, b) => (b.conviction_pct ?? 0) - (a.conviction_pct ?? 0))[0];
  return {
    king: c.king,
    kingIsOwner: c.king_is_owner,
    contested: Boolean(c.is_contested),
    lockers: c.holder_count ?? hs.length,
    thresholdUsedPct: c.threshold_used_pct,
    eligible: c.takeover_eligible,
    enforced: c.takeover_enforced,
    etaDays: c.gate_eta_days,
    kingShare: c.owner_conviction_pct,
    challengerShare: challenger?.conviction_pct ?? (c.king ? 0 : null),
    lockedPctSupply: c.total_locked_pct_supply,
    unlocking: c.total_locked_decaying,
    unlockHalfLifeDays: c.unlock_half_life_days,
  };
}

export function activity(trades: Trade[], nowMs: number, days: number): Activity {
  const since = nowMs - days * 86_400_000;
  const inWin = trades.filter((t) => Date.parse(t.at) >= since);
  const sells = inWin.filter((t) => t.side === "sell");
  const sold = sells.reduce((a, t) => a + t.tao, 0);
  const bought = inWin.filter((t) => t.side === "buy").reduce((a, t) => a + t.tao, 0);
  return { windowDays: days, sold, bought, net: bought - sold, sells: sells.length, largestSell: sells.reduce<Trade | null>((m, t) => (!m || t.tao > m.tao ? t : m), null), trades: inWin };
}

export function bigSellers(trades: Trade[], owner: string | null, nowMs: number, days: number, minTao: number) {
  const since = nowMs - days * 86_400_000;
  const list = trades.filter((t) => t.side === "sell" && t.tao >= minTao && Date.parse(t.at) >= since);
  const by = new Map<string, { account: string; tao: number; count: number; isOwner: boolean }>();
  for (const t of list) {
    const s = by.get(t.account) ?? { account: t.account, tao: 0, count: 0, isOwner: t.account === owner };
    s.tao += t.tao;
    s.count++;
    by.set(t.account, s);
  }
  const sellers = [...by.values()].sort((a, b) => b.tao - a.tao);
  return { minTao, total: list.reduce((a, t) => a + t.tao, 0), count: list.length, byOwner: sellers.filter((s) => s.isOwner).reduce((a, s) => a + s.tao, 0), sellers: sellers.slice(0, 8), trades: list.slice(0, 20) };
}

const fmt = (x: number, d = 0) => x.toLocaleString("en-US", { maximumFractionDigits: d });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** Governance score, 0..100 (higher is safer), with one flag per finding. */
export function governanceRisk(s: Pick<SubnetMarket, "taoInPool" | "alphaInPool">, g: Pick<Governance, "takeover" | "owner30d" | "bigSells7d"> & { investigation?: SubnetInvestigation | null }): { score: number; level: Level; flags: Flag[] } {
  const flags: Flag[] = [];
  const add = (label: string, detail: string, weight: number, tone?: Tone) => flags.push({ label, detail, weight, tone: tone ?? (weight >= 15 ? "bad" : weight > 0 ? "warn" : "ok") });
  const t = g.takeover;
  const pool = s.taoInPool || 1;

  if (!t) add("Ownership", "No conviction data for this subnet.", 0, "neutral");
  else if (!t.king) add("Ownership", "Nobody has locked conviction: the first hotkey to lock enough can take the subnet once the bar is cleared.", 15);
  else if (t.kingIsOwner === false) {
    if (t.eligible && t.enforced) add("Takeover", `Hotkey ${short(t.king)} leads the conviction and meets the takeover conditions: ownership can change hands now.`, 35);
    else if (t.eligible) add("Takeover", `Hotkey ${short(t.king)} meets the takeover conditions; the chain does not execute takeovers yet.`, 20);
    else add("Takeover", `A non-owner hotkey leads the conviction at ${fmt(t.thresholdUsedPct ?? 0)}% of the bar${t.etaDays !== null ? `, about ${fmt(t.etaDays)} days from clearing it` : ""}.`, (t.thresholdUsedPct ?? 0) >= 50 ? 20 : 10);
  } else {
    if ((t.thresholdUsedPct ?? 0) < 100) add("Ownership", `The owner leads but holds only ${fmt(t.thresholdUsedPct ?? 0)}% of the bar: a larger lock could overtake it.`, 8);
    else add("Ownership", `The owner leads the conviction and clears the bar (${fmt(t.thresholdUsedPct ?? 0)}%).`, 0);
    if (t.challengerShare !== null && t.kingShare && t.challengerShare >= t.kingShare * 0.5) add("Challenger", `Another hotkey holds ${fmt(t.challengerShare)}% of the conviction against the owner's ${fmt(t.kingShare)}%.`, 12);
  }
  if (t?.unlocking && t.unlocking > 0 && s.alphaInPool > 0) {
    // Alpha leaving decaying locks could reach the market: compare it with the alpha side of the pool.
    const share = t.unlocking / s.alphaInPool;
    if (share > 0.05) add("Unlocking", `${fmt(t.unlocking)} α is unlocking (half-life ${fmt(t.unlockHalfLifeDays ?? 0)} days).`, 6);
  }

  const o = g.owner30d;
  const soldShare = o.sold / pool;
  if (o.sold > 0 && o.net < 0 && soldShare > 0.02) add("Owner selling", `The owner sold ${fmt(o.sold)} τ in ${o.windowDays} days (${fmt(soldShare * 100, 1)}% of the pool), net ${fmt(o.net)} τ.`, 25);
  else if (o.sold > 0 && o.net < 0 && soldShare > 0.005) add("Owner selling", `The owner sold ${fmt(o.sold)} τ in ${o.windowDays} days, net ${fmt(o.net)} τ.`, 12);
  else if (o.sold > 0) add("Owner activity", `Owner sold ${fmt(o.sold)} τ and bought ${fmt(o.bought)} τ in ${o.windowDays} days.`, 0);
  else add("Owner activity", o.bought > 0 ? `The owner only bought (${fmt(o.bought)} τ) in ${o.windowDays} days.` : `No owner trades in ${o.windowDays} days.`, 0);

  const b = g.bigSells7d;
  const bigShare = b.total / pool;
  if (bigShare > 0.5) add("Large sells", `${b.count} sell${b.count === 1 ? "" : "s"} of ${fmt(b.minTao)} τ or more in 7 days, ${fmt(b.total)} τ in all: ${fmt(bigShare * 100)}% of the pool.`, 25);
  else if (bigShare > 0.1) add("Large sells", `${b.count} sells of ${fmt(b.minTao)} τ or more in 7 days, ${fmt(b.total)} τ in all (${fmt(bigShare * 100, 1)}% of the pool).`, 15);
  else if (bigShare > 0.03) add("Large sells", `${b.count} sells of ${fmt(b.minTao)} τ or more in 7 days, ${fmt(b.total)} τ in all.`, 6);
  else add("Large sells", b.count ? `${b.count} large sells in 7 days, ${fmt(b.total)} τ.` : "No large sells in 7 days.", 0);
  const top = b.sellers[0];
  if (top && b.total > 0 && top.tao / b.total > 0.6 && b.count >= 3) add("One seller", `${short(top.account)}${top.isOwner ? " (the owner)" : ""} made ${fmt((top.tao / b.total) * 100)}% of the large sells.`, 6);

  const inv = g.investigation;
  if (inv) {
    // Chain Insights (SN134): who the owners are, MEV on the pool, where owner money went, who is exiting.
    const days = Math.round(inv.window.hours / 24);
    const risky = inv.owners.flatMap((o) => o.riskLabels.filter((_, i) => o.riskLevels[i] === "high" || o.riskLevels[i] === "critical").map((l) => `${short(o.coldkey)}: ${l}`));
    if (risky.length) add("Owner label", `An owner coldkey carries a high-risk label (${risky.join(", ")}).`, 25);
    else if (inv.owners.length) {
      const known = [...new Set(inv.owners.flatMap((o) => o.riskLabels))];
      add("Owner label", known.length ? `Owner coldkeys labelled ${known.join(", ")} (low risk).` : "Owner coldkeys carry no risk label.", 0);
    }
    const sw = inv.sandwiches;
    const victim = sw.reduce((a, x) => a + x.victimTao, 0);
    if (sw.length >= 5) add("Sandwich trades", `${sw.length}${sw.length >= 10 ? "+" : ""} sandwich trades in ${days} days around ${fmt(victim)} τ of other people's trades: buyers here get front-run.`, 10);
    else if (sw.length) add("Sandwich trades", `${sw.length} sandwich trade${sw.length === 1 ? "" : "s"} in ${days} days.`, 4);
    else add("Sandwich trades", `No sandwich trades detected in ${days} days.`, 0);
    const riskyFlow = inv.ownerFlows.find((f) => f.riskLevels.some((l) => l === "high" || l === "critical"));
    if (riskyFlow) add("Owner funds", `Owner money flowed to ${short(riskyFlow.to)}, labelled ${riskyFlow.labels.join(", ") || "high risk"} ($${fmt(riskyFlow.usd)}).`, 20);
    const exchange = inv.ownerFlows.find((f) => f.labels.some((l) => /exchange|cex/i.test(l)));
    if (exchange) add("Owner to exchange", `Owner money flowed to an exchange address ${short(exchange.to)} ($${fmt(exchange.usd)}).`, 8);
    const ownerSold = inv.ownerTrades.filter((t) => t.side === "sell").reduce((a, t) => a + t.tao, 0);
    const ownerBought = inv.ownerTrades.filter((t) => t.side === "buy").reduce((a, t) => a + t.tao, 0);
    if (ownerSold - ownerBought > pool * 0.01) add("Owner selling (SN134)", `Owner coldkeys sold ${fmt(ownerSold)} τ and bought ${fmt(ownerBought)} τ in ${inv.ownerWindowDays} days.`, 15);
    const exit = [...inv.wallets].sort((a, b2) => a.net - b2.net)[0];
    if (exit && -exit.net > pool * 0.05) add("Largest exit", `${short(exit.coldkey)} sold a net ${fmt(-exit.net)} τ in ${days} days (${fmt((-exit.net / pool) * 100, 1)}% of the pool).`, 8);
  }

  const score = Math.max(0, 100 - flags.reduce((a, f) => a + f.weight, 0));
  flags.sort((a, b2) => b2.weight - a.weight);
  return { score, level: levelOf(score), flags };
}

const cache = globalThis as { vibitGov?: Map<string, { at: number; value: Promise<unknown> }>; vibitGovLast?: Map<number, unknown> };
function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  cache.vibitGov ??= new Map();
  const hit = cache.vibitGov.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn();
  cache.vibitGov.set(key, { at: Date.now(), value });
  value.catch(() => cache.vibitGov?.delete(key));
  return value;
}

const minTaoFor = (s: Pick<SubnetMarket, "taoInPool">) => Math.round(Math.max(100, s.taoInPool * 0.005));

type Base = Pick<Governance, "netuid" | "source" | "fetchedAt" | "owner" | "takeover" | "owner30d" | "bigSells7d">;

function build(netuid: number, s: SubnetMarket, owner: string | null, conv: ApiConviction | null, ownerTrades: Trade[], sells: Trade[], nowMs: number, source: MarketSource, fetchedAt: string): Base {
  return { netuid, source, fetchedAt, owner, takeover: toTakeover(conv), owner30d: activity(ownerTrades, nowMs, 30), bigSells7d: bigSellers(sells, owner, nowMs, 7, minTaoFor(s)) };
}

/** Adds the SN134 investigation (recorded subnet calls) to the Taoswap reads and scores the whole. */
async function withInvestigation(s: SubnetMarket, base: Base): Promise<Governance> {
  let investigation: SubnetInvestigation | null = null;
  let investigationError: string | null = null;
  let investigationRecorded = false;
  let calls: CallRecord[] = [];
  try {
    const r = await investigateSubnet(s.netuid);
    investigation = r.data;
    calls = r.calls;
  } catch (e) {
    investigationError = e instanceof Error ? e.message : String(e);
    const call = (e as { call?: CallRecord }).call;
    if (call) calls = [call];
    investigation = recordedInvestigation(s.netuid);
    investigationRecorded = investigation !== null;
  }
  return { ...base, investigation, investigationError, investigationRecorded, calls, ...governanceRisk(s, { ...base, investigation }) };
}

/** Governance view of one subnet. Three Taoswap reads, cached for two minutes; a failure falls back to the last result or the fixture. */
export async function governance(s: SubnetMarket): Promise<Governance> {
  return withInvestigation(s, await marketGovernance(s));
}

async function marketGovernance(s: SubnetMarket): Promise<Base> {
  const n = s.netuid;
  const fx = (fixture as Fixture)[String(n)];
  const mock = (): Base => {
    const at = "2026-12-29T13:40:00Z";
    if (!fx) return build(n, s, s.owner, null, [], [], Date.parse(at), "mock", at);
    return build(n, s, fx.owner, fx.conviction, toTrades(fx.owner_trades), toTrades(fx.big_sells), Date.parse(at), "mock", at);
  };
  if (dataMode() !== "live") return mock();
  try {
    const g = await cached(`gov:${n}`, 120_000, async () => {
      const owner = s.owner;
      const [detail, ot, bs] = await Promise.all([
        taoswapGet<{ owner: string | null; conviction: ApiConviction | null }>(`${BASE}/v2/subnets/${n}/`),
        owner ? taoswapGet<{ results: ApiTrade[] }>(`${BASE}/trades/?netuid=${n}&coldkey=${owner}`) : Promise.resolve({ results: [] }),
        taoswapGet<{ results: ApiTrade[] }>(`${BASE}/trades/?netuid=${n}&side=sell&min_value_rao=${minTaoFor(s) * 1e9}`),
      ]);
      return build(n, s, detail.owner ?? owner, detail.conviction, toTrades(ot.results), toTrades(bs.results), Date.now(), "live", new Date().toISOString());
    });
    cache.vibitGovLast ??= new Map();
    cache.vibitGovLast.set(n, g);
    return g;
  } catch (e) {
    console.warn(`taoswap governance ${n}: ${e instanceof Error ? e.message : String(e)}`);
    return (cache.vibitGovLast?.get(n) as Base | undefined) ?? mock();
  }
}
