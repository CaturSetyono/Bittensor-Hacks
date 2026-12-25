import { ScanInputError } from "./security/scan";
import { InputError } from "./service";

/** JSON response; errors from bad input become 400, anything else 500 with a short message. */
export async function handle(fn: () => Promise<unknown>, status = 200): Promise<Response> {
  try {
    return Response.json(await fn(), { status, headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof InputError || e instanceof ScanInputError || e instanceof RateLimited) return Response.json({ error: e.message }, { status: e instanceof RateLimited ? 429 : 400 });
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ error: message.slice(0, 300) }, { status: 502 });
  }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const v = await req.json();
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw new InputError("Body must be a JSON object.");
  }
}

export class RateLimited extends Error {}

const buckets = globalThis as { vibitRate?: Map<string, { n: number; reset: number }> };

/** Fixed window per client and bucket. Only for calls that spend subnet credits or start work. */
export function rateLimit(req: Request, bucket: string, perMinute: number) {
  buckets.vibitRate ??= new Map();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const b = buckets.vibitRate.get(key);
  if (!b || b.reset < now) {
    buckets.vibitRate.set(key, { n: 1, reset: now + 60_000 });
    return;
  }
  if (++b.n > perMinute) throw new RateLimited(`Too many requests. Limit: ${perMinute} per minute.`);
}
