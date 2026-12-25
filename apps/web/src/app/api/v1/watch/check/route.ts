import { handle, rateLimit } from "@/lib/api";
import { checkAll } from "@/lib/watch";

/** POST /api/v1/watch/check: check every watched item now. */
export async function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "watch-check", 6);
    return checkAll();
  });
}
