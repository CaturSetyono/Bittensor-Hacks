// Client for the vibit REST API (/api/v1). No dependencies.
// To pay per call with x402, pass a payment-aware fetch, e.g. wrapFetchWithPayment(fetch, client) from @x402/fetch.

export type Asset = "BTC" | "ETH" | "SOL" | "XRP" | "HYPE" | "HBAR";
export type Horizon = "1h" | "24h";
export type Source = "live" | "mock";

export type CallRecord = {
  id: string;
  subnet: string;
  netuid: number;
  operation: string;
  endpoint: string;
  source: Source;
  startedAt: string;
  latencyMs: number;
  status: "ok" | "error";
  inputHash: string;
  outputHash: string | null;
  costUsd?: number;
  error?: string;
};

export type FanPoint = { t: string; p05: number; p20: number; p50: number; p80: number; p95: number };
export type Signal = { score: number; parts: { label: string; value: number; weight: number; note: string }[] };

export type AssetView = {
  asset: Asset;
  horizon: Horizon;
  forecast: { asset: string; horizon: Horizon; spot: number; generatedAt: string; points: FanPoint[]; volatility: number } | null;
  forecastError?: string;
  consensus: { long: number; short: number; flat: number; miners: number; topMinerReturn: number; asOf: string; delayed: boolean } | null;
  consensusError?: string;
  signal: Signal;
  risk: "low" | "elevated" | "high";
  calls: CallRecord[];
  [k: string]: unknown;
};

export type PositionInput = { asset: Asset; horizon?: Horizon; side: "long" | "short"; entry: number; size: number; leverage: number };
export type PositionResult = {
  risk: { liquidationPrice: number; liquidationProbability: number; var95: number; pnlAtMedian: number; horizon: string; method: string };
  synthTable: unknown;
  calls: CallRecord[];
};

export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type ScanReport = {
  id: string;
  name: string;
  sourceHash: string;
  status: "running" | "done" | "failed";
  engine: "bitsec" | "heuristic";
  createdAt: string;
  finishedAt: string | null;
  findings: { id: string; title: string; severity: Severity; description: string; file: string | null; line: number | null; recommendation: string }[];
  summary: string | null;
  error?: string;
  callIds: string[];
};

export type Brief = {
  kind: "asset" | "contract" | "entity";
  target: string;
  title: string;
  risk: "low" | "elevated" | "high";
  narrative: string;
  narrativeSource: "chutes" | "template";
  calls: CallRecord[];
  [k: string]: unknown;
};

export type AgentDecision = { target: string; action: string; tone: "ok" | "warn" | "bad" | "neutral"; reason: string; href?: string };
export type AgentRun = { id: string; agent: string; at: string; decisions: AgentDecision[]; summary: string; summarySource: "chutes" | "template"; callIds: string[]; error?: string };
export type Agent = { id: string; name: string; role: string; sector: string; subnets: string[]; description: string; rules: string[]; watches: string[] };

export class VibitError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type ClientOptions = { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number };

export function createClient(options: ClientOptions = {}) {
  const base = new URL(options.baseUrl ?? "http://localhost:3000");
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("baseUrl must be http or https");
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 60_000;

  async function call<T>(path: string, init: { method?: string; query?: Record<string, string | undefined>; body?: unknown } = {}): Promise<T> {
    const url = new URL(path, base);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, v);
    const res = await doFetch(url, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      throw new VibitError(`Non-JSON response (HTTP ${res.status})`, res.status);
    }
    if (!res.ok) throw new VibitError((data as { error?: string } | null)?.error ?? `HTTP ${res.status}`, res.status);
    return data as T;
  }

  return {
    predict: (asset: Asset, horizon: Horizon = "24h") => call<AssetView>("/api/v1/predict", { query: { asset, horizon } }),
    positionRisk: (input: PositionInput) => call<PositionResult>("/api/v1/position", { method: "POST", body: input }),
    events: (entity?: string) => call<{ round: unknown; groups: unknown[]; calls: CallRecord[] }>("/api/v1/events", { query: { entity } }),
    scan: (files: { path: string; content: string }[], name?: string) => call<ScanReport>("/api/v1/scan", { method: "POST", body: { name, files } }),
    getScan: (id: string) => call<ScanReport>(`/api/v1/scan/${encodeURIComponent(id)}`),
    /** Polls until a scan finishes or the deadline passes. */
    async waitForScan(id: string, opts: { everyMs?: number; maxMs?: number } = {}) {
      const until = Date.now() + (opts.maxMs ?? 35 * 60_000);
      for (;;) {
        const s = await call<ScanReport>(`/api/v1/scan/${encodeURIComponent(id)}`);
        if (s.status !== "running" || Date.now() > until) return s;
        await new Promise((r) => setTimeout(r, opts.everyMs ?? 10_000));
      }
    },
    brief: (target: string) => call<Brief>("/api/v1/brief", { query: { target } }),
    calls: (opts: { subnet?: string; limit?: number } = {}) => call<{ calls: CallRecord[] }>("/api/v1/calls", { query: { subnet: opts.subnet, limit: opts.limit?.toString() } }),
    subnets: () => call<{ subnets: unknown[] }>("/api/v1/subnets"),
    agents: () => call<{ agents: (Agent & { latestRun: AgentRun | null })[] }>("/api/v1/agents"),
    agent: (id: string) => call<Agent & { runs: AgentRun[] }>(`/api/v1/agents/${encodeURIComponent(id)}`),
    runAgent: (id: string) => call<AgentRun>(`/api/v1/agents/${encodeURIComponent(id)}/run`, { method: "POST" }),
    runAllAgents: () => call<{ runs: AgentRun[] }>("/api/v1/agents/run", { method: "POST" }),
    watch: (kind: "asset" | "entity" | "contract", target: string) => call<{ id: string }>("/api/v1/watch", { method: "POST", body: { kind, target } }),
  };
}

export type VibitClient = ReturnType<typeof createClient>;
