import { handle, rateLimit } from "@/lib/api";
import { isAgentId, runAgent } from "@/lib/agents";

/** POST /api/v1/agents/{id}/run: run one agent now. */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/agents/[id]/run">) {
  const { id } = await ctx.params;
  if (!isAgentId(id)) return Response.json({ error: "Unknown agent." }, { status: 404 });
  return handle(async () => {
    rateLimit(req, "agent-run", 20);
    return runAgent(id);
  });
}
