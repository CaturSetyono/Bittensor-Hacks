import { connection } from "next/server";
import { handle } from "@/lib/api";
import { subnetHealth } from "@/lib/health";

/** GET /api/v1/subnets: integrations, live or mock, and 24h call health. */
export async function GET() {
  await connection();
  return handle(async () => ({
    subnets: (await subnetHealth()).map(({ meta, live, keySet, calls, errors, p50, last }) => ({ ...meta, keyEnv: undefined, live, credentials: keySet, calls24h: calls, errors24h: errors, medianLatencyMs: p50, lastCallAt: last?.startedAt ?? null })),
  }));
}
