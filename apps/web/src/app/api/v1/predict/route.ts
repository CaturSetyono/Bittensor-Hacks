import { handle } from "@/lib/api";
import { assetView, parseAsset, parseHorizon } from "@/lib/service";

/** GET /api/v1/predict?asset=BTC&horizon=24h */
export async function GET(req: Request) {
  const url = new URL(req.url);
  return handle(async () => assetView(parseAsset(url.searchParams.get("asset")), parseHorizon(url.searchParams.get("horizon"))));
}
