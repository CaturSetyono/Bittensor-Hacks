import { handle } from "@/lib/api";
import { store } from "@/lib/store";

/** GET /api/v1/calls?subnet=synth&limit=100: provenance records. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? 100) || 100, 1), 1000);
  return handle(async () => ({ calls: await store.calls({ subnet: sp.get("subnet") ?? undefined, limit }) }));
}
