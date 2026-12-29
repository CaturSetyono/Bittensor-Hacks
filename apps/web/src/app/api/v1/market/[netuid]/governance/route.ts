import { handle } from "@/lib/api";
import { governanceView, parseNetuid } from "@/lib/market/view";

/** GET /api/v1/market/51/governance: takeover risk from conviction locks, owner trades (30d) and large sells (7d). */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/market/[netuid]/governance">) {
  const { netuid } = await ctx.params;
  return handle(() => governanceView(parseNetuid(netuid)));
}
