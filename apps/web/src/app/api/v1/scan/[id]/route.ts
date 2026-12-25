import { handle } from "@/lib/api";
import { refreshScan } from "@/lib/security/scan";

/** GET /api/v1/scan/{id}: the report. A running Bitsec job is checked once per request. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/scan/[id]">) {
  const { id } = await ctx.params;
  const scan = await refreshScan(id);
  if (!scan) return Response.json({ error: "No scan with that id." }, { status: 404 });
  return handle(async () => scan);
}
