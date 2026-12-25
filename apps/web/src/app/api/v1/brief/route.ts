import { handle, rateLimit } from "@/lib/api";
import { riskBrief } from "@/lib/service";

/** GET /api/v1/brief?target=BTC | scan_… | Iran */
export async function GET(req: Request) {
  return handle(async () => {
    rateLimit(req, "brief", 30);
    return riskBrief(new URL(req.url).searchParams.get("target") ?? "");
  });
}
