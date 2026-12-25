import { timingSafeEqual } from "node:crypto";
import { handle } from "@/lib/api";
import { runAll } from "@/lib/agents";
import { checkAll } from "@/lib/watch";

/** Checks the watchlist and runs every agent. GET /api/cron/watch with "Authorization: Bearer $CRON_SECRET" (Vercel Cron sends it). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return handle(async () => {
    const watch = await checkAll();
    const runs = await runAll();
    return { ...watch, agentRuns: runs.length };
  });
}
