// One gate for every Taoswap request: at most 4 in flight (the API allows 8 on /trades per IP),
// and one retry after a 429, waiting what Retry-After asks (capped at 5 s).
import { getJson } from "../subnets/call";

const MAX = 4;
const g = globalThis as { vibitTsGate?: { active: number; queue: (() => void)[] } };
const gate = () => (g.vibitTsGate ??= { active: 0, queue: [] });

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  const s = gate();
  if (s.active >= MAX) await new Promise<void>((r) => s.queue.push(r));
  s.active++;
  try {
    return await fn();
  } finally {
    s.active--;
    s.queue.shift()?.();
  }
}

export async function taoswapGet<T>(url: string, timeoutMs = 15_000): Promise<T> {
  return slot(async () => {
    try {
      return await getJson<T>(url, { timeoutMs });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (!m.includes("HTTP 429")) throw e;
      const wait = Math.min(5, Number(/"retry_after":\s*(\d+)/.exec(m)?.[1] ?? 1)) * 1000;
      await new Promise((r) => setTimeout(r, wait + 200));
      return getJson<T>(url, { timeoutMs });
    }
  });
}
