import { handle } from "@/lib/api";
import { marketOverview } from "@/lib/market/view";

/** GET /api/v1/market: every subnet token with price, pool, structural score and signal. */
export async function GET() {
  return handle(async () => {
    const v = await marketOverview();
    return { ...v, rows: v.rows.map((r) => ({ ...r, sparkline: undefined })) };
  });
}
