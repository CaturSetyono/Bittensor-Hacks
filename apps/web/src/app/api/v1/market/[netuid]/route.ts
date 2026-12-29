import { handle } from "@/lib/api";
import { parseNetuid, parseResolution, subnetMarketView } from "@/lib/market/view";

/** GET /api/v1/market/51?resolution=1h */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/market/[netuid]">) {
  const { netuid } = await ctx.params;
  const res = new URL(req.url).searchParams.get("resolution") ?? undefined;
  return handle(() => subnetMarketView(parseNetuid(netuid), parseResolution(res)));
}
