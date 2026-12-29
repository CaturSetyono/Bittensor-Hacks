import { body, handle, rateLimit } from "@/lib/api";
import type { TradeInput } from "@/lib/market/risk";
import { parseNetuid, tradeCheckView } from "@/lib/market/view";

/** POST /api/v1/market/51/check {side, type, amount, limitPrice?, slippage?, expiryDays?}: pre-trade risk, no order is placed. */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/market/[netuid]/check">) {
  const { netuid } = await ctx.params;
  return handle(async () => {
    // The explanation can spend Chutes credits.
    rateLimit(req, "market-check", 30);
    return tradeCheckView(parseNetuid(netuid), await body<Partial<TradeInput>>(req));
  });
}
