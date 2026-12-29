import { handle } from "@/lib/api";
import { candles } from "@/lib/market/taoswap";
import { parseNetuid, parseResolution } from "@/lib/market/view";

/** GET /api/v1/market/51/candles?resolution=4h: OHLCV in TAO per alpha. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/market/[netuid]/candles">) {
  const { netuid } = await ctx.params;
  const res = new URL(req.url).searchParams.get("resolution") ?? undefined;
  return handle(async () => {
    const r = parseResolution(res);
    const c = await candles(parseNetuid(netuid), r);
    return { netuid: Number(netuid.replace(/^sn/i, "")), resolution: r, ...c };
  });
}
