// stdio MCP server that forwards every message to a vibit deployment's /api/mcp endpoint.
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: unknown };

export function createServer(options: { baseUrl?: string; fetcher?: typeof fetch; timeoutMs?: number } = {}) {
  const base = new URL(options.baseUrl ?? "http://localhost:3000");
  if (!["http:", "https:"].includes(base.protocol)) throw new Error("Invalid base URL");
  const endpoint = new URL("/api/mcp", base);
  const fetcher = options.fetcher ?? fetch;
  const error = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

  return async (msg: Rpc): Promise<unknown> => {
    if (!msg || typeof msg.method !== "string") return error(msg?.id, -32600, "Invalid Request");
    if (msg.method === "notifications/initialized" || msg.id === undefined) return null;
    try {
      const res = await fetcher(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(msg),
        signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
      });
      if (res.status === 202) return null;
      const data = await res.json().catch(() => null);
      if (data && typeof data === "object" && "jsonrpc" in data) return data;
      return error(msg.id, -32000, `Upstream HTTP ${res.status}`);
    } catch {
      return error(msg.id, -32000, `vibit is unreachable at ${base.origin}`);
    }
  };
}
