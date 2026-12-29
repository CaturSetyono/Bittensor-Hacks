// One list of REST endpoints, shared by /mcp, /llms.txt and /api/v1/openapi.json.
export type Endpoint = { method: "GET" | "POST" | "DELETE"; path: string; summary: string; params?: string; body?: string };

export const ENDPOINTS: Endpoint[] = [
  { method: "GET", path: "/api/v1/predict", summary: "Forecast fan (Synth), miner consensus (Vanta), macro event pressure (Numinous) and combined signal for an asset.", params: "asset=BTC|ETH|SOL|XRP|HYPE|HBAR, horizon=1h|24h" },
  { method: "POST", path: "/api/v1/position", summary: "Liquidation price and probability, and 95% value at risk, for a leveraged position.", body: '{"asset":"BTC","horizon":"24h","side":"long","entry":97000,"size":1000,"leverage":5}' },
  { method: "GET", path: "/api/v1/events", summary: "Numinous event forecasts of the latest round, grouped by statement.", params: "entity=Iran (optional)" },
  { method: "POST", path: "/api/v1/scan", summary: "Scan Solidity files. Bitsec scans start as running; poll the scan.", body: '{"name":"Vault","files":[{"path":"Vault.sol","content":"…"}]}' },
  { method: "GET", path: "/api/v1/scan/{id}", summary: "A scan report: status, findings, summary and the calls behind it." },
  { method: "GET", path: "/api/v1/scan", summary: "Recent scans." },
  { method: "GET", path: "/api/v1/brief", summary: "Risk Brief for an asset, a scan id or an entity.", params: "target=BTC | scan_… | Iran" },
  { method: "GET", path: "/api/v1/agents", summary: "The vibit agents, their rules and latest runs." },
  { method: "GET", path: "/api/v1/agents/{id}", summary: "One agent and its last 20 runs." },
  { method: "POST", path: "/api/v1/agents/{id}/run", summary: "Run one agent now (vibit, atlas, nimbus, lumen, quill)." },
  { method: "POST", path: "/api/v1/agents/run", summary: "Run every agent, the coordinator last." },
  { method: "GET", path: "/api/v1/calls", summary: "Provenance records of subnet calls.", params: "subnet=synth|vanta|numinous|bitsec|chutes|chaininsights, limit=1..1000" },
  { method: "GET", path: "/api/v1/subnets", summary: "Integrated subnets, live or mock, and 24h call health." },
  { method: "GET", path: "/api/v1/market", summary: "Every subnet token (alpha): price, pool, emission, holders, vibit structural score and market signal. Market data from the Taoswap API, not a subnet." },
  { method: "GET", path: "/api/v1/market/{netuid}", summary: "One subnet token: market figures, structural risk flags, signal, candles and recent trades.", params: "resolution=15m|1h|4h|1d (optional)" },
  { method: "GET", path: "/api/v1/market/{netuid}/candles", summary: "OHLCV candles in TAO per alpha.", params: "resolution=15m|1h|4h|1d (optional)" },
  { method: "GET", path: "/api/v1/market/{netuid}/governance", summary: "Governance risk: takeover by conviction locks, owner selling, large sells, plus a Chain Insights (SN134) investigation (owner labels and flows, sandwich trades), score 0..100 and a Chutes (SN64) explanation." },
  { method: "GET", path: "/api/v1/account/{coldkey}", summary: "Risk card of a Bittensor coldkey from Chain Insights (SN134): labels, risk labels, USD flows, owned subnets." },
  { method: "POST", path: "/api/v1/market/{netuid}/check", summary: "Pre-trade risk for a buy or sell of alpha (impact, slippage, size, structure, signal, limit fill chance). No order is placed.", body: '{"side":"buy","type":"limit","amount":50,"limitPrice":0.11,"slippage":0.005,"expiryDays":7}' },
  { method: "GET", path: "/api/v1/watch", summary: "Watchlist and alerts." },
  { method: "POST", path: "/api/v1/watch", summary: "Watch an asset, entity or scan id.", body: '{"kind":"asset","target":"BTC"}' },
  { method: "POST", path: "/api/v1/watch/check", summary: "Check every watched item now." },
];

export function openApi(origin: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of ENDPOINTS) {
    const params = e.params
      ? e.params.split(", ").map((p) => ({ name: p.split("=")[0], in: "query", required: !p.includes("optional"), schema: { type: "string" }, description: p }))
      : [];
    if (e.path.includes("{coldkey}")) params.push({ name: "coldkey", in: "path", required: true, schema: { type: "string" }, description: "Bittensor account key (48 characters, starts with 5)" });
    if (e.path.includes("{netuid}")) params.push({ name: "netuid", in: "path", required: true, schema: { type: "string" }, description: "subnet number, e.g. 51" });
    if (e.path.includes("{id}")) params.push({ name: "id", in: "path", required: true, schema: { type: "string" }, description: e.path.includes("agents") ? "agent id" : "scan id" });
    paths[e.path] ??= {};
    paths[e.path][e.method.toLowerCase()] = {
      summary: e.summary,
      parameters: params.length ? params : undefined,
      requestBody: e.body ? { required: true, content: { "application/json": { example: JSON.parse(e.body.replace("…", "")) } } } : undefined,
      responses: { "200": { description: "JSON" }, "400": { description: "Bad input: {error}" }, "429": { description: "Rate limited" }, "502": { description: "Subnet call failed: {error}" } },
    };
  }
  return { openapi: "3.1.0", info: { title: "vibit API", version: "0.2.0", description: "Risk intelligence from Bittensor subnets. Every subnet-backed response includes provenance records in `calls`." }, servers: [{ url: origin }], paths };
}
