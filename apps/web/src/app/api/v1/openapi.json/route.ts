import { openApi } from "@/lib/docs";

export function GET(req: Request) {
  return Response.json(openApi(new URL(req.url).origin));
}
