import { connection } from "next/server";
import { body, handle } from "@/lib/api";
import { InputError, isAsset } from "@/lib/service";
import { store } from "@/lib/store";

export async function GET() {
  await connection();
  return handle(async () => ({ watch: await store.watchlist(), alerts: await store.alerts(50) }));
}

/** POST /api/v1/watch {kind: "asset" | "entity" | "contract", target} */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ kind?: string; target?: string }>(req);
    const target = String(b.target ?? "").trim().slice(0, 80);
    if (!target) throw new InputError("target is required");
    if (b.kind === "asset") {
      if (!isAsset(target)) throw new InputError("Unknown asset.");
      return store.addWatch({ kind: "asset", target: target.toUpperCase() });
    }
    if (b.kind === "contract") {
      if (!(await store.scan(target))) throw new InputError("No scan with that id.");
      return store.addWatch({ kind: "contract", target });
    }
    if (b.kind === "entity") return store.addWatch({ kind: "entity", target });
    throw new InputError("kind must be asset, entity or contract");
  }, 201);
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  return handle(async () => {
    await store.removeWatch(id);
    return { ok: true };
  });
}
