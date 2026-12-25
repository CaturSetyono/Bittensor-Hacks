import { body, handle, rateLimit } from "@/lib/api";
import { InputError, parseAsset, parseHorizon, positionView } from "@/lib/service";

/** POST /api/v1/position {asset, horizon, side, entry, size, leverage} */
export async function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "position", 30);
    const b = await body<Record<string, unknown>>(req);
    if (b.side !== "long" && b.side !== "short") throw new InputError("side must be long or short");
    const v = await positionView(parseAsset(String(b.asset ?? "")), parseHorizon(b.horizon as string | undefined), {
      side: b.side,
      entry: Number(b.entry),
      size: Number(b.size),
      leverage: Number(b.leverage),
    });
    return { risk: v.risk, synthTable: v.synthTable, calls: v.calls };
  });
}
