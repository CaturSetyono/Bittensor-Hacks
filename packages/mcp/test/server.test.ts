import { describe, expect, test } from "bun:test";
import { createServer } from "../src/server";

describe("createServer", () => {
  test("forwards a request and returns the upstream reply", async () => {
    let sent: unknown;
    const fetcher = (async (url: URL, init: RequestInit) => {
      expect(String(url)).toBe("https://vibit.example/api/mcp");
      sent = JSON.parse(String(init.body));
      return Response.json({ jsonrpc: "2.0", id: 1, result: { tools: [{ name: "predict_asset" }] } });
    }) as unknown as typeof fetch;
    const server = createServer({ baseUrl: "https://vibit.example", fetcher });
    const reply = (await server({ jsonrpc: "2.0", id: 1, method: "tools/list" })) as { result: { tools: { name: string }[] } };
    expect(reply.result.tools[0].name).toBe("predict_asset");
    expect(sent).toEqual({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  });

  test("notifications get no reply", async () => {
    const server = createServer({ fetcher: (async () => Response.json({})) as unknown as typeof fetch });
    expect(await server({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });

  test("network failure becomes a JSON-RPC error", async () => {
    const server = createServer({ fetcher: (async () => { throw new Error("down"); }) as unknown as typeof fetch });
    const reply = (await server({ jsonrpc: "2.0", id: 7, method: "tools/list" })) as { id: number; error: { code: number } };
    expect(reply.id).toBe(7);
    expect(reply.error.code).toBe(-32000);
  });

  test("rejects invalid base URLs", () => {
    expect(() => createServer({ baseUrl: "ftp://x" })).toThrow();
  });
});
