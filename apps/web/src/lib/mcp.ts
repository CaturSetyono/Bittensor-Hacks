// MCP over HTTP (JSON-RPC 2.0): tools/list and tools/call for agents. The stdio bridge in @vibit/mcp forwards here.
import { createScan, refreshScan, validateFiles } from "./security/scan";
import { assetView, eventsView, InputError, isAsset, parseAsset, parseHorizon, positionView, riskBrief } from "./service";
import { store } from "./store";
import { AGENTS, isAgentId, latestRuns, runAgent } from "./agents";
import { subnetHealth } from "./health";
import type { TradeInput } from "./market/risk";
import { accountView, governanceView, parseColdkey, parseNetuid, subnetMarketView, tradeCheckView } from "./market/view";

type Tool = { name: string; description: string; inputSchema: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<unknown> };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const asset = { type: "string", enum: ["BTC", "ETH", "SOL", "XRP", "HYPE", "HBAR"] };
const horizon = { type: "string", enum: ["1h", "24h"], default: "24h" };

/** Drops long arrays from replies so they fit an agent's context. */
function compact(v: Awaited<ReturnType<typeof assetView>>) {
  return {
    ...v,
    forecast: v.forecast && { ...v.forecast, points: [v.forecast.points[0], v.forecast.points[v.forecast.points.length - 1]] },
    calls: v.calls.map((c) => ({ id: c.id, subnet: c.subnet, netuid: c.netuid, source: c.source, status: c.status })),
  };
}

export const TOOLS: Tool[] = [
  {
    name: "predict_asset",
    description: "Price forecast (Synth SN50), miner positioning (Vanta SN8), macro event pressure (Numinous SN6) and the combined signal for one asset.",
    inputSchema: { type: "object", properties: { asset, horizon }, required: ["asset"] },
    run: async (a) => compact(await assetView(parseAsset(str(a.asset)), parseHorizon(str(a.horizon) || undefined))),
  },
  {
    name: "position_risk",
    description: "Liquidation probability and 95% value at risk for a leveraged position, from the Synth forecast fan.",
    inputSchema: {
      type: "object",
      properties: { asset, horizon, side: { type: "string", enum: ["long", "short"] }, entry: { type: "number" }, size: { type: "number", description: "Margin in USD" }, leverage: { type: "number" } },
      required: ["asset", "side", "entry", "size", "leverage"],
    },
    run: async (a) => {
      if (a.side !== "long" && a.side !== "short") throw new InputError("side must be long or short");
      const v = await positionView(parseAsset(str(a.asset)), parseHorizon(str(a.horizon) || undefined), { side: a.side, entry: Number(a.entry), size: Number(a.size), leverage: Number(a.leverage) });
      return { risk: v.risk, synthTable: v.synthTable, calls: v.calls.map((c) => c.id) };
    },
  },
  {
    name: "event_forecasts",
    description: "Numinous (SN6) miner forecasts of news events over 30 days, grouped by statement, optionally filtered by entity.",
    inputSchema: { type: "object", properties: { entity: { type: "string" }, limit: { type: "number", default: 20 } } },
    run: async (a) => {
      const v = await eventsView(str(a.entity) || undefined);
      return { round: v.round, events: v.groups.slice(0, Math.min(Number(a.limit) || 20, 100)), calls: v.calls.map((c) => c.id), error: v.error };
    },
  },
  {
    name: "scan_contract",
    description: "Scan Solidity files for vulnerabilities with a Bitsec (SN60) agent, or offline heuristics when no worker is configured. Bitsec scans return status running; poll get_scan.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" }, files: { type: "array", items: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["content"] } } },
      required: ["files"],
    },
    run: async (a) => createScan(str(a.name), validateFiles(a.files)),
  },
  {
    name: "get_scan",
    description: "A scan report by id, with findings and summary.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    run: async (a) => (await refreshScan(str(a.id))) ?? { error: "No scan with that id." },
  },
  {
    name: "risk_brief",
    description: "Risk Brief for an asset (BTC), a scan id (scan_…) or an entity (Iran): scores, events and a short narrative.",
    inputSchema: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    run: async (a) => {
      const b = await riskBrief(str(a.target));
      return { ...b, security: b.security && { score: b.security.score, counts: b.security.counts, scanId: b.security.scan.id }, calls: b.calls.map((c) => ({ id: c.id, subnet: c.subnet, source: c.source })) };
    },
  },
  {
    name: "watch",
    description: "Add an asset, entity or scan id to the watchlist.",
    inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["asset", "entity", "contract"] }, target: { type: "string" } }, required: ["kind", "target"] },
    run: async (a) => {
      const target = str(a.target).trim().slice(0, 80);
      if (!target) throw new InputError("target is required");
      if (a.kind === "asset" && !isAsset(target)) throw new InputError("Unknown asset.");
      if (a.kind === "contract" && !(await store.scan(target))) throw new InputError("No scan with that id.");
      if (a.kind !== "asset" && a.kind !== "entity" && a.kind !== "contract") throw new InputError("kind must be asset, entity or contract");
      return store.addWatch({ kind: a.kind, target: a.kind === "asset" ? target.toUpperCase() : target });
    },
  },
  {
    name: "list_agents",
    description: "The vibit agents (market forecaster, position guardian, event analyst, security auditor, coordinator), their rules and latest decisions.",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      const runs = await latestRuns();
      return AGENTS.map((a) => ({ id: a.id, role: a.role, subnets: a.subnets, rules: a.rules, latest: runs[a.id] ? { at: runs[a.id]!.at, summary: runs[a.id]!.summary, decisions: runs[a.id]!.decisions } : null }));
    },
  },
  {
    name: "run_agent",
    description: "Run one vibit agent now and return its decisions. Ids: vibit, atlas, nimbus, lumen, quill.",
    inputSchema: { type: "object", properties: { id: { type: "string", enum: AGENTS.map((a) => a.id) } }, required: ["id"] },
    run: async (a) => {
      const id = str(a.id);
      if (!isAgentId(id)) throw new InputError("Unknown agent.");
      const r = await runAgent(id);
      return { ...r, callIds: r.callIds.length };
    },
  },
  {
    name: "list_subnets",
    description: "The Bittensor subnets vibit uses, whether each runs live, and 24h call health.",
    inputSchema: { type: "object", properties: {} },
    run: async () => (await subnetHealth()).map(({ meta, live, calls, errors }) => ({ netuid: meta.netuid, name: meta.name, sector: meta.sector, live, calls24h: calls, errors24h: errors })),
  },
  {
    name: "subnet_market",
    description: "Market and structural risk of one Bittensor subnet token (alpha): price, pool depth, holders, miners, deregistration, vibit structural score and market signal. Market data from the Taoswap API, not a subnet.",
    inputSchema: { type: "object", properties: { netuid: { type: "number", description: "Subnet number, e.g. 51" } }, required: ["netuid"] },
    run: async (a) => {
      const v = await subnetMarketView(parseNetuid(a.netuid));
      return { ...v, candles: undefined, subnet: { ...v.subnet, sparkline: undefined }, trades: v.trades.slice(0, 5) };
    },
  },
  {
    name: "subnet_governance",
    description: "Governance risk of a Bittensor subnet: whether its ownership can be taken over (conviction locks), whether the owner is selling (30 days) and large sells (7 days), plus a Chain Insights (SN134) investigation: owner labels, where owner money went, sandwich trades and the biggest net flows. A 0..100 score and a plain-language explanation (Chutes, SN64). Pool and conviction data from the Taoswap API, which is not a subnet.",
    inputSchema: { type: "object", properties: { netuid: { type: "number", description: "Subnet number, e.g. 64" } }, required: ["netuid"] },
    run: async (a) => {
      const g = await governanceView(parseNetuid(a.netuid));
      return { ...g, owner30d: { ...g.owner30d, trades: g.owner30d.trades.slice(0, 5) }, bigSells7d: { ...g.bigSells7d, trades: undefined }, calls: g.calls.map((c) => ({ id: c.id, subnet: c.subnet, netuid: c.netuid, operation: c.operation, source: c.source, status: c.status })) };
    },
  },
  {
    name: "account_risk",
    description: "Risk card of a Bittensor coldkey from Chain Insights (SN134): its labels and risk labels, money in and out in USD, where its money went, and the subnets it owns.",
    inputSchema: { type: "object", properties: { coldkey: { type: "string", description: "48-character account key starting with 5" } }, required: ["coldkey"] },
    run: async (a) => {
      const v = await accountView(parseColdkey(a.coldkey));
      return { ...v, calls: v.calls.map((c) => ({ id: c.id, subnet: c.subnet, netuid: c.netuid, source: c.source, status: c.status })) };
    },
  },
  {
    name: "subnet_trade_check",
    description: "Pre-trade risk for buying or selling a subnet's alpha: price impact against the pool, slippage, size vs pool and volume, structural score, signal, and fill chance for a limit order. Does not place an order.",
    inputSchema: {
      type: "object",
      properties: {
        netuid: { type: "number" },
        side: { type: "string", enum: ["buy", "sell"] },
        type: { type: "string", enum: ["market", "limit"], default: "market" },
        amount: { type: "number", description: "TAO for a buy, alpha for a sell" },
        limitPrice: { type: "number", description: "TAO per alpha, limit orders only" },
        slippage: { type: "number", description: "Fraction, default 0.005" },
        expiryDays: { type: "number", description: "Limit order lifetime, default 7" },
      },
      required: ["netuid", "side", "amount"],
    },
    run: async (a) => tradeCheckView(parseNetuid(a.netuid), a as Partial<TradeInput>),
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: unknown } };

export const SERVER_INFO = { name: "vibit-mcp", version: "0.2.0" };

export async function handleRpc(msg: Rpc): Promise<unknown> {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: msg?.id ?? null, result });
  const error = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code, message } });
  if (!msg || typeof msg.method !== "string") return error(-32600, "Invalid Request");
  if (msg.method === "notifications/initialized") return null;
  if (msg.method === "initialize") return ok({ protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: SERVER_INFO });
  if (msg.method === "ping") return ok({});
  if (msg.method === "tools/list") return ok({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
  if (msg.method !== "tools/call") return error(-32601, "Method not found");
  const tool = TOOLS.find((t) => t.name === msg.params?.name);
  if (!tool) return error(-32602, "Unknown tool");
  const args = msg.params?.arguments ?? {};
  if (typeof args !== "object" || Array.isArray(args)) return error(-32602, "Invalid arguments");
  try {
    const value = await tool.run(args as Record<string, unknown>);
    return ok({ content: [{ type: "text", text: JSON.stringify(value) }], isError: false });
  } catch (e) {
    return ok({ content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true });
  }
}
