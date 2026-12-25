import { rateLimit, RateLimited } from "@/lib/api";
import { handleRpc, SERVER_INFO, TOOLS } from "@/lib/mcp";

/** GET /api/mcp: a short description for humans and crawlers. */
export function GET() {
  return Response.json({ ...SERVER_INFO, transport: "JSON-RPC 2.0 over HTTP POST", tools: TOOLS.map((t) => t.name) });
}

/** POST /api/mcp: one JSON-RPC message or a batch. */
export async function POST(req: Request) {
  try {
    rateLimit(req, "mcp", 60);
  } catch (e) {
    if (e instanceof RateLimited) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: e.message } }, { status: 429 });
    throw e;
  }
  let msg: unknown;
  try {
    msg = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }
  if (Array.isArray(msg)) {
    const replies = (await Promise.all(msg.slice(0, 20).map((m) => handleRpc(m)))).filter((r) => r !== null);
    return Response.json(replies);
  }
  const reply = await handleRpc(msg as Parameters<typeof handleRpc>[0]);
  return reply === null ? new Response(null, { status: 202 }) : Response.json(reply);
}
