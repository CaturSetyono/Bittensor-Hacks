import { handle, rateLimit } from "@/lib/api";
import { runAll } from "@/lib/agents";

/** POST /api/v1/agents/run: run every agent, the coordinator last. */
export async function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "agent-run-all", 6);
    return { runs: await runAll() };
  });
}
