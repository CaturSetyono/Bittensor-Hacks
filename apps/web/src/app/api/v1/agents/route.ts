import { connection } from "next/server";
import { handle } from "@/lib/api";
import { AGENTS, latestRuns } from "@/lib/agents";

/** GET /api/v1/agents: every agent with its rules and latest run. */
export async function GET() {
  await connection();
  return handle(async () => {
    const runs = await latestRuns();
    return { agents: AGENTS.map((a) => ({ ...a, latestRun: runs[a.id] ?? null })) };
  });
}
