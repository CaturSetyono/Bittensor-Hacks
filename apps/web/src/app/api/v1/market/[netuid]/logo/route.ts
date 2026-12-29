import { subnetLogo } from "@/lib/market/taoswap";

/** GET /api/v1/market/51/logo: the subnet's identity logo, or 404 when it has none. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/market/[netuid]/logo">) {
  const { netuid } = await ctx.params;
  const n = Number(netuid);
  if (!Number.isInteger(n) || n < 1 || n > 1024) return new Response(null, { status: 400 });
  const logo = await subnetLogo(n);
  if (!logo) return new Response(null, { status: 404, headers: { "cache-control": "public, max-age=3600" } });
  return new Response(logo.body, { headers: { "content-type": logo.type, "cache-control": "public, max-age=86400, immutable", "x-content-type-options": "nosniff" } });
}
