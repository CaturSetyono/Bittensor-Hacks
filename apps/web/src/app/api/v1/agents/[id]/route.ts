import { handle } from "@/lib/api";
import { agentDef } from "@/lib/agents";
import { store } from "@/lib/store";

/** GET /api/v1/agents/{id}: the agent and its last 20 runs. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/agents/[id]">) {
  const { id } = await ctx.params;
  const def = agentDef(id);
  if (!def) return Response.json({ error: "Unknown agent." }, { status: 404 });
  return handle(async () => ({ ...def, runs: await store.agentRuns({ agent: id, limit: 20 }) }));
}
