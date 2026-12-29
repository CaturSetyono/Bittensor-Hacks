import { handle, rateLimit } from "@/lib/api";
import { accountView, parseColdkey } from "@/lib/market/view";

/** GET /api/v1/account/5F…: risk card of a coldkey from Chain Insights (SN134). */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/account/[coldkey]">) {
  const { coldkey } = await ctx.params;
  return handle(async () => {
    // Each new coldkey spends Chain Insights units.
    rateLimit(req, "account", 20);
    return accountView(parseColdkey(coldkey));
  });
}
