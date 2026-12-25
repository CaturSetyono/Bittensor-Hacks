import { connection } from "next/server";
import { body, handle, rateLimit } from "@/lib/api";
import { createScan, validateFiles } from "@/lib/security/scan";
import { store } from "@/lib/store";

/** POST /api/v1/scan {name?, files:[{path, content}]} -> ScanReport. Bitsec scans return status "running"; poll GET /api/v1/scan/{id}. */
export async function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "scan", 10);
    const b = await body<{ name?: string; files?: unknown }>(req);
    return createScan(String(b.name ?? ""), validateFiles(b.files));
  }, 201);
}

/** GET /api/v1/scan -> recent scans */
export async function GET() {
  await connection();
  return handle(async () => ({ scans: (await store.scans(50)).map(({ findings, ...s }) => ({ ...s, findings: findings.length })) }));
}
