import { createHash } from "node:crypto";
import { newId, store } from "../store";
import { SUBNETS } from "./registry";
import type { CallRecord, Result, Source, SubnetId } from "./types";

export class SubnetError extends Error {
  constructor(
    message: string,
    readonly call: CallRecord,
  ) {
    super(message);
  }
}

/** Stable JSON: object keys sorted, so the same input always hashes the same. */
export function stableJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .filter((k) => o[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`)
    .join(",")}}`;
}

export const sha256 = (v: unknown) => `sha256:${createHash("sha256").update(typeof v === "string" ? v : stableJson(v)).digest("hex")}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs one subnet call, times it, hashes its input and output, and stores the record.
 * Reads are retried once on failure. Calls that submit work (for example a scan job) pass retry: false.
 */
export async function recordCall<T>(
  opts: { subnet: SubnetId; operation: string; endpoint: string; input: unknown; source: Source; costUsd?: number; retry?: boolean },
  run: () => Promise<T>,
): Promise<Result<T>> {
  const started = Date.now();
  const base = {
    id: newId("call"),
    subnet: opts.subnet,
    netuid: SUBNETS[opts.subnet].netuid,
    operation: opts.operation,
    endpoint: opts.endpoint,
    source: opts.source,
    startedAt: new Date(started).toISOString(),
    inputHash: sha256(opts.input ?? null),
    costUsd: opts.costUsd,
  };
  const attempts = opts.retry === false ? 1 : 2;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const data = await run();
      const call: CallRecord = { ...base, latencyMs: Date.now() - started, outputHash: sha256(data ?? null), status: "ok" };
      await store.addCall(call);
      return { data, call };
    } catch (e) {
      lastError = e;
      if (i + 1 < attempts) await sleep(300 + Math.random() * 200);
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  const call: CallRecord = { ...base, latencyMs: Date.now() - started, outputHash: null, status: "error", error: message.slice(0, 300) };
  await store.addCall(call);
  throw new SubnetError(message, call);
}

/** fetch with a timeout that throws on non-2xx, with the status and a short body in the message. */
export async function getJson<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 15_000, ...rest } = init;
  const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 160);
    throw new Error(`HTTP ${res.status} from ${new URL(url).host}${body ? `: ${body}` : ""}`);
  }
  return (await res.json()) as T;
}

const memoStore = globalThis as { vibitMemo?: Map<string, { at: number; value: Promise<Result<unknown>> }> };

/**
 * Reuses a recent result instead of calling the subnet again, so page views do not spend credits.
 * A cached result keeps the record of the call that produced it. Failed calls are not cached.
 */
export function memo<T>(key: string, ttlMs: number, fn: () => Promise<Result<T>>): Promise<Result<T>> {
  memoStore.vibitMemo ??= new Map();
  const m = memoStore.vibitMemo;
  const hit = m.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<Result<T>>;
  const value = fn();
  m.set(key, { at: Date.now(), value });
  value.catch(() => {
    if (m.get(key)?.value === value) m.delete(key);
  });
  return value;
}
