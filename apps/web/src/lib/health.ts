import { store } from "./store";
import { isLive, SUBNET_LIST } from "./subnets/registry";

export async function subnetHealth() {
  const since = Date.now() - 24 * 3_600_000;
  const all = (await store.calls({ limit: 2000 })).filter((c) => Date.parse(c.startedAt) >= since);
  return SUBNET_LIST.map((meta) => {
    const calls = all.filter((c) => c.subnet === meta.id && c.operation !== "heuristic_scan");
    const lat = calls.map((c) => c.latencyMs).sort((a, b) => a - b);
    const lastErr = calls.find((c) => c.status === "error");
    return {
      meta,
      live: isLive(meta.id),
      keySet: meta.keyEnv ? Boolean(process.env[meta.keyEnv]) : true,
      calls: calls.length,
      errors: calls.filter((c) => c.status === "error").length,
      p50: lat.length ? lat[Math.floor(lat.length / 2)] : null,
      last: calls[0] ?? null,
      lastError: lastErr?.error ?? null,
    };
  });
}

/** Totals over the last 24 hours for the dashboard. */
export async function dailyStats() {
  const since = Date.now() - 24 * 3_600_000;
  const today = (await store.calls({ limit: 2000 })).filter((c) => Date.parse(c.startedAt) >= since);
  return {
    calls: today.length,
    errors: today.filter((c) => c.status === "error").length,
    costUsd: today.reduce((s, c) => s + (c.costUsd ?? 0), 0),
    subnetsUsed: new Set(today.filter((c) => c.status === "ok" && c.operation !== "heuristic_scan").map((c) => c.subnet)).size,
  };
}

/** Figures for the landing page: calls in the last 24h, how many were live, average latency of the ones that succeeded. */
export async function callStats24h() {
  const since = Date.now() - 24 * 3_600_000;
  const day = (await store.calls({ limit: 2000 })).filter((c) => Date.parse(c.startedAt) >= since);
  const ok = day.filter((c) => c.status === "ok");
  return { calls: day.length, live: day.filter((c) => c.source === "live").length, avgLatencyMs: ok.length ? Math.round(ok.reduce((s, c) => s + c.latencyMs, 0) / ok.length) : 0 };
}
