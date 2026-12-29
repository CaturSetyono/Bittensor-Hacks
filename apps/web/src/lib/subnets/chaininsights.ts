// SN134 Chain Insights: an investigation graph of Bittensor (and other chains), read with Cypher over MCP.
// Endpoint https://mcp.chain-insights.ai/mcp, tools graph_query and graph_query_batch, network "bittensor".
// Every call is signed with an EVM key (see cia-proof.ts); the free tier needs no funds: 1,250 units a day per key.
// The reads below are the ones the official `chain-insights` package (MIT) runs for its subnet and wallet tools.
// Graph values are chain data: they are shown as text and never followed as instructions.
import fixture from "./fixtures/chaininsights.json";
import { memo, recordCall } from "./call";
import { PROOF_HEADER, walletProof } from "./cia-proof";
import { isLive } from "./registry";
import type { CallRecord, Result } from "./types";

const ENDPOINT = process.env.CHAIN_INSIGHTS_MCP_URL ?? "https://mcp.chain-insights.ai/mcp";
const NETWORK = "bittensor";
/** Results are cached this long so the free daily allowance covers the agents and the pages. */
const TTL_MS = Number(process.env.CHAIN_INSIGHTS_TTL_HOURS ?? 12) * 3_600_000;
const HOUR = 3_600_000;

export type CiOwner = { coldkey: string; labels: string[]; riskLabels: string[]; riskLevels: string[] };
export type CiSummary = { buyTao: number; sellTao: number; buys: number; sells: number; open: number | null; close: number | null; high: number | null; low: number | null };
export type CiWallet = { coldkey: string; buyTao: number; sellTao: number; buys: number; sells: number; net: number };
export type CiSandwich = { actor: string; at: string; block: number; profitTao: number; victimTao: number; victims: number; shape: string };
export type CiTrade = { coldkey: string; at: string; side: "buy" | "sell"; tao: number; alpha: number; hotkey: string | null };
export type CiFlow = { from: string; to: string; labels: string[]; riskLevels: string[]; usd: number; lastAt: string | null };

export type SubnetInvestigation = {
  netuid: number;
  subnet: string; // graph address, subnet:<netuid>@<registered height>
  registeredHeight: number;
  window: { start: string; end: string; hours: number };
  ownerWindowDays: number;
  owners: CiOwner[];
  summary: CiSummary | null;
  wallets: CiWallet[];
  sandwiches: CiSandwich[];
  ownerTrades: CiTrade[];
  ownerFlows: CiFlow[];
  notRead: string[];
  unitsBilled: number;
};

type QueryAnswer = { id?: string; ok?: boolean; results?: Record<string, unknown>[]; billed_units?: number; error?: string; error_detail?: { code?: string; fix?: string } };
type ToolEnvelope = { facts?: { query?: QueryAnswer; queries?: QueryAnswer[]; batch?: { billed_units?: number } }; error?: string; error_detail?: { code?: string } };

export class ChainInsightsError extends Error {}

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const iso = (ms: unknown): string => new Date(num(ms)).toISOString();
const SS58 = /^5[1-9A-HJ-NP-Za-km-z]{47}$/;

/** A Bittensor account key as the graph takes it; anything else is refused before it reaches a query. */
export function isAccountKey(v: string): boolean {
  return SS58.test(v);
}

const quota = globalThis as { vibitCiBlockedUntil?: number };

/** How long to stay off the endpoint after a 402 that names no reset time. The free tier has a daily unit budget and a
 * per-key compute-time budget; the second one frees up within minutes. */
const PAUSE_MS = 15 * 60_000;

async function rpc(tool: string, args: Record<string, unknown>): Promise<ToolEnvelope> {
  // After a 402, pause instead of sending requests that will be refused.
  if (quota.vibitCiBlockedUntil && Date.now() < quota.vibitCiBlockedUntil) throw new ChainInsightsError(`Chain Insights free allowance used up; next try after ${new Date(quota.vibitCiBlockedUntil).toISOString().slice(11, 16)} UTC.`);
  const key = process.env.CHAIN_INSIGHTS_SIGNING_KEY ?? "";
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", [PROOF_HEADER]: walletProof(key, new URL(ENDPOINT).host) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  });
  const text = await res.text();
  if (res.status === 402) {
    // The free allowance is spent (x-cia-free-spent names which budget, e.g. "key"); the 402 also carries an x402 offer.
    quota.vibitCiBlockedUntil = Date.now() + PAUSE_MS;
    throw new ChainInsightsError(`Chain Insights free allowance used up (${res.headers.get("x-cia-free-spent") ?? "unknown"} budget); next try after ${new Date(quota.vibitCiBlockedUntil).toISOString().slice(11, 16)} UTC.`);
  }
  if (!res.ok) throw new ChainInsightsError(`HTTP ${res.status} from Chain Insights: ${text.slice(0, 160)}`);
  // The server may answer as an event stream; take the last JSON data line.
  const json = res.headers.get("content-type")?.includes("event-stream") ? (text.split("\n").filter((l) => l.startsWith("data:")).pop()?.slice(5) ?? "{}") : text;
  const body = JSON.parse(json) as { result?: { isError?: boolean; structuredContent?: ToolEnvelope; content?: { text?: string }[] }; error?: { message?: string } };
  if (body.error) throw new ChainInsightsError(`Chain Insights: ${body.error.message ?? "error"}`);
  const env = body.result?.structuredContent ?? (body.result?.content?.[0]?.text ? (JSON.parse(body.result.content[0].text) as ToolEnvelope) : {});
  if (body.result?.isError || env.error) throw new ChainInsightsError(`Chain Insights: ${env.error ?? env.error_detail?.code ?? body.result?.content?.[0]?.text?.slice(0, 160) ?? "refused"}`);
  return env;
}

async function batch(queries: { id: string; query: string }[]): Promise<{ answers: Map<string, QueryAnswer>; units: number }> {
  const env = await rpc("graph_query_batch", { network: NETWORK, queries });
  const answers = new Map<string, QueryAnswer>();
  for (const q of env.facts?.queries ?? []) if (q.id) answers.set(q.id, q);
  // Every section failing means the batch itself was refused (allowance, rate limit): an error, not empty data.
  if (queries.length && ![...answers.values()].some((a) => a.ok !== false)) throw new ChainInsightsError(`Chain Insights batch refused: ${[...answers.values()][0]?.error ?? "no results"}`);
  return { answers, units: env.facts?.batch?.billed_units ?? 0 };
}

const rows = (a: QueryAnswer | undefined): Record<string, unknown>[] | null => (a && a.ok !== false && Array.isArray(a.results) ? a.results : null);

/** The investigation recorded on 29 Dec 2026 (mock mode, and the fallback shown when a live read fails). */
export function recordedInvestigation(netuid: number): SubnetInvestigation | null {
  return (fixture as Record<string, SubnetInvestigation>)[String(netuid)] ?? null;
}

/** Registration address of the active subnet with this number: subnet:<netuid>@<registered height>. */
export async function subnetAddress(netuid: number): Promise<Result<{ address: string; height: number } | null>> {
  const query = `USE topology MATCH (s:Subnet) WHERE s.netuid = ${netuid} AND s.removed_height IS NULL RETURN s.address AS address, s.registered_height AS height LIMIT 2`;
  const live = isLive("chaininsights");
  return memo(`ci:reg:${netuid}`, 24 * HOUR, () =>
    recordCall({ subnet: "chaininsights", operation: "subnet_registration", endpoint: `${ENDPOINT} graph_query`, input: { network: NETWORK, query }, source: live ? "live" : "mock" }, async () => {
      if (!live) {
        const f = (fixture as Record<string, SubnetInvestigation>)[String(netuid)];
        return f ? { address: f.subnet, height: f.registeredHeight } : null;
      }
      const env = await rpc("graph_query", { network: NETWORK, query });
      const q = env.facts?.query;
      // A refused or failed query is an error, not "no such subnet" (that answer is cached for a day).
      if (!q || q.ok === false || !Array.isArray(q.results)) throw new ChainInsightsError(`Chain Insights registration read failed: ${q?.error ?? q?.error_detail?.code ?? "no result"}`);
      const r = q.results[0];
      const address = typeof r?.address === "string" ? r.address : null;
      return address && /^subnet:\d+@\d+$/.test(address) ? { address, height: num(r?.height) } : null;
    }),
  );
}

export function parseSubnetReads(answers: Map<string, QueryAnswer>) {
  const notRead: string[] = [];
  const get = (id: string) => {
    const r = rows(answers.get(id));
    if (!r) notRead.push(id);
    return r ?? [];
  };
  const owners: CiOwner[] = get("owner")
    .filter((r, i, all) => typeof r.coldkey === "string" && isAccountKey(r.coldkey as string) && all.findIndex((x) => x.coldkey === r.coldkey) === i)
    .map((r) => ({ coldkey: r.coldkey as string, labels: strs(r.labels).filter((l) => l !== "Address"), riskLabels: strs(r.risk_labels), riskLevels: strs(r.risk_levels) }));
  const s = get("summary")[0]?.summary as Record<string, unknown> | null | undefined;
  const summary: CiSummary | null = s ? { buyTao: num(s.buy_tao), sellTao: num(s.sell_tao), buys: num(s.buys), sells: num(s.sells), open: numOrNull(s.open), close: numOrNull(s.close), high: numOrNull(s.high), low: numOrNull(s.low) } : null;
  const wallets: CiWallet[] = get("wallets")
    .map((r) => (r.wallets ?? r) as Record<string, unknown>)
    .filter((w) => typeof w.coldkey === "string")
    .map((w) => ({ coldkey: w.coldkey as string, buyTao: num(w.buy_tao), sellTao: num(w.sell_tao), buys: num(w.buys), sells: num(w.sells), net: num(w.buy_tao) - num(w.sell_tao) }));
  const sandwiches: CiSandwich[] = get("sandwiches")
    .map((r) => (r.sandwiches ?? r) as Record<string, unknown>)
    .filter((w) => typeof w.actor === "string")
    .map((w) => ({ actor: w.actor as string, at: iso(w.block_timestamp), block: num(w.block_height), profitTao: num(w.profit_tao), victimTao: num(w.victim_tao), victims: num(w.victims), shape: typeof w.shape === "string" ? w.shape : "sandwich" }));
  return { owners, summary, wallets, sandwiches, notRead };
}

export function parseOwnerReads(answers: Map<string, QueryAnswer>, owners: string[]) {
  const notRead: string[] = [];
  const ownerTrades: CiTrade[] = [];
  const ownerFlows: CiFlow[] = [];
  owners.forEach((coldkey, i) => {
    const t = rows(answers.get(`trades${i}`));
    if (!t) notRead.push(`trades${i}`);
    for (const r of t ?? []) {
      const side = r.side === "sell" || r.side === "unstake" ? "sell" : r.side === "buy" || r.side === "stake" ? "buy" : null;
      if (side) ownerTrades.push({ coldkey, at: iso(r.block_timestamp), side, tao: Math.abs(num(r.tao)), alpha: Math.abs(num(r.alpha)), hotkey: typeof r.hotkey === "string" ? r.hotkey : null });
    }
    const f = rows(answers.get(`flows${i}`));
    if (!f) notRead.push(`flows${i}`);
    for (const r of f ?? []) if (typeof r.to === "string") ownerFlows.push({ from: coldkey, to: r.to, labels: strs(r.labels).filter((l) => l !== "Address"), riskLevels: strs(r.risk), usd: num(r.usd), lastAt: r.last ? iso(r.last) : null });
  });
  ownerTrades.sort((a, b) => b.at.localeCompare(a.at));
  ownerFlows.sort((a, b) => b.usd - a.usd);
  return { ownerTrades, ownerFlows, notRead };
}

/**
 * What the graph knows about one subnet: its owner coldkeys and their labels, price and TAO flow over the last
 * `hours`, the biggest wallets, sandwich trades, and the owners' own trades and outgoing money flows.
 * Three recorded calls (registration, subnet reads, owner reads), each cached for CHAIN_INSIGHTS_TTL_HOURS.
 */
export async function investigateSubnet(netuid: number, hours = 168, ownerDays = 7): Promise<{ data: SubnetInvestigation | null; calls: CallRecord[] }> {
  const live = isLive("chaininsights");
  const reg = await subnetAddress(netuid);
  if (!reg.data) return { data: null, calls: [reg.call] };
  const subject = `(s:Subnet {address: "${reg.data.address}"})`;
  // Windows end on the hour so the cache key, and the hashed input, stay stable within the hour.
  const end = Math.floor(Date.now() / HOUR) * HOUR;
  const start = end - hours * HOUR;
  const window = `s.block_timestamp >= ${start} AND s.block_timestamp < ${end}`;
  const subnetQueries = [
    { id: "owner", query: `USE topology MATCH (a:Address)-[:OWNS_SUBNET]->${subject} RETURN a.address AS coldkey, a.labels AS labels, a.label_risk_labels AS risk_labels, a.label_risk_levels AS risk_levels LIMIT 2` },
    { id: "summary", query: `USE facts MATCH ${subject} WHERE ${window} RETURN s.summary AS summary LIMIT 1` },
    { id: "wallets", query: `USE facts MATCH ${subject} WHERE ${window} RETURN s.wallets AS wallets LIMIT 10` },
    { id: "sandwiches", query: `USE facts MATCH ${subject} WHERE ${window} RETURN s.sandwiches AS sandwiches LIMIT 10` },
  ];
  const fx = (fixture as Record<string, SubnetInvestigation>)[String(netuid)];
  const subnetCall = await memo(`ci:subnet:${netuid}:${hours}`, TTL_MS, () =>
    recordCall({ subnet: "chaininsights", operation: "subnet_activity", endpoint: `${ENDPOINT} graph_query_batch`, input: { network: NETWORK, queries: subnetQueries }, source: live ? "live" : "mock" }, async () => {
      if (!live) return fx ? { owners: fx.owners, summary: fx.summary, wallets: fx.wallets, sandwiches: fx.sandwiches, notRead: [], units: 0 } : null;
      const b = await batch(subnetQueries);
      return { ...parseSubnetReads(b.answers), units: b.units };
    }),
  );
  const sub = subnetCall.data;
  if (!sub) return { data: null, calls: [reg.call, subnetCall.call] };

  const owners = sub.owners.map((o) => o.coldkey).filter(isAccountKey).slice(0, 2);
  // A SubnetTrade read spans at most seven days.
  const oStart = end - Math.min(7, ownerDays) * 24 * HOUR;
  const ownerQueries = owners.flatMap((coldkey, i) => [
    { id: `trades${i}`, query: `USE facts MATCH (t:SubnetTrade {coldkey: "${coldkey}", netuid: ${netuid}}) WHERE t.block_timestamp >= ${oStart} AND t.block_timestamp < ${end} RETURN t.block_timestamp AS block_timestamp, t.side AS side, t.tao AS tao, t.alpha AS alpha, t.hotkey AS hotkey LIMIT 20` },
    { id: `flows${i}`, query: `USE topology MATCH (a:Address {address: "${coldkey}"})-[f:FLOWED_TO]->(b:Address) RETURN b.address AS to, b.labels AS labels, b.label_risk_levels AS risk, f.amount_usd_sum AS usd, f.last_seen_timestamp AS last LIMIT 8` },
  ]);
  const calls = [reg.call, subnetCall.call];
  let own: { ownerTrades: CiTrade[]; ownerFlows: CiFlow[]; notRead: string[]; units: number } = { ownerTrades: [], ownerFlows: [], notRead: [], units: 0 };
  if (ownerQueries.length) {
    const ownerCall = await memo(`ci:owner:${netuid}:${ownerDays}:${owners.join(",")}`, TTL_MS, () =>
      recordCall({ subnet: "chaininsights", operation: "owner_activity", endpoint: `${ENDPOINT} graph_query_batch`, input: { network: NETWORK, queries: ownerQueries }, source: live ? "live" : "mock" }, async () => {
        if (!live) return fx ? { ownerTrades: fx.ownerTrades, ownerFlows: fx.ownerFlows, notRead: [], units: 0 } : { ownerTrades: [], ownerFlows: [], notRead: [], units: 0 };
        const b = await batch(ownerQueries);
        return { ...parseOwnerReads(b.answers, owners), units: b.units };
      }),
    );
    calls.push(ownerCall.call);
    own = ownerCall.data;
  }
  return {
    data: {
      netuid,
      subnet: reg.data.address,
      registeredHeight: reg.data.height,
      window: { start: new Date(start).toISOString(), end: new Date(end).toISOString(), hours },
      ownerWindowDays: ownerDays,
      owners: sub.owners,
      summary: sub.summary,
      wallets: sub.wallets,
      sandwiches: sub.sandwiches,
      ownerTrades: own.ownerTrades,
      ownerFlows: own.ownerFlows,
      notRead: [...sub.notRead, ...own.notRead],
      unitsBilled: sub.units + own.units,
    },
    calls,
  };
}

export type AccountCard = { address: string; labels: string[]; riskLabels: string[]; riskLevels: string[]; totalInUsd: number; totalOutUsd: number; netFlowUsd: number; flows: CiFlow[] };

/** An owner coldkey from the recording of 29 Dec 2026 (USD totals were not recorded), or null. */
export function recordedAccount(coldkey: string): AccountCard | null {
  for (const f of Object.values(fixture as Record<string, SubnetInvestigation>)) {
    const o = f.owners.find((x) => x.coldkey === coldkey);
    if (o) return { address: coldkey, labels: o.labels, riskLabels: o.riskLabels, riskLevels: o.riskLevels, totalInUsd: 0, totalOutUsd: 0, netFlowUsd: 0, flows: f.ownerFlows.filter((x) => x.from === coldkey) };
  }
  return null;
}

/** One coldkey: its labels and risk labels, and where its money went. One recorded call. */
export async function accountCard(coldkey: string): Promise<Result<AccountCard | null>> {
  if (!isAccountKey(coldkey)) throw new ChainInsightsError("Not a Bittensor account key (48 characters of base58 starting with 5).");
  const live = isLive("chaininsights");
  const queries = [
    { id: "card", query: `USE topology MATCH (a:Address {address: "${coldkey}"}) RETURN a.labels AS labels, a.label_risk_labels AS risk_labels, a.label_risk_levels AS risk_levels, a.total_in_usd AS total_in_usd, a.total_out_usd AS total_out_usd, a.net_flow_usd AS net_flow_usd LIMIT 1` },
    { id: "flows0", query: `USE topology MATCH (a:Address {address: "${coldkey}"})-[f:FLOWED_TO]->(b:Address) RETURN b.address AS to, b.labels AS labels, b.label_risk_levels AS risk, f.amount_usd_sum AS usd, f.last_seen_timestamp AS last LIMIT 10` },
  ];
  return memo(`ci:card:${coldkey}`, TTL_MS, () =>
    recordCall({ subnet: "chaininsights", operation: "account_card", endpoint: `${ENDPOINT} graph_query_batch`, input: { network: NETWORK, queries }, source: live ? "live" : "mock" }, async () => {
      if (!live) return recordedAccount(coldkey);
      const b = await batch(queries);
      const c = rows(b.answers.get("card"))?.[0];
      if (!c) return null;
      return {
        address: coldkey,
        labels: strs(c.labels).filter((l) => l !== "Address"),
        riskLabels: strs(c.risk_labels),
        riskLevels: strs(c.risk_levels),
        totalInUsd: num(c.total_in_usd),
        totalOutUsd: num(c.total_out_usd),
        netFlowUsd: num(c.net_flow_usd),
        flows: parseOwnerReads(b.answers, [coldkey]).ownerFlows,
      };
    }),
  );
}
