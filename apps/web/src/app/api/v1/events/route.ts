import { handle } from "@/lib/api";
import { eventsView } from "@/lib/service";

/** GET /api/v1/events?entity=Iran */
export async function GET(req: Request) {
  const entity = new URL(req.url).searchParams.get("entity")?.slice(0, 80) || undefined;
  return handle(() => eventsView(entity));
}
