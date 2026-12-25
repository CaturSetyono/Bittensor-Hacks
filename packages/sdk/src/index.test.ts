import { describe, expect, test } from "bun:test";
import { createClient, VibitError } from "./index";

function fakeFetch(handler: (url: URL, init: RequestInit) => { status?: number; body: unknown }) {
  const seen: { url: URL; init: RequestInit }[] = [];
  const f = (async (input: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(input));
    seen.push({ url, init });
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { f, seen };
}

describe("createClient", () => {
  test("predict builds the query", async () => {
    const { f, seen } = fakeFetch(() => ({ body: { asset: "BTC" } }));
    const c = createClient({ baseUrl: "https://vibit.example", fetch: f });
    await c.predict("BTC", "1h");
    expect(seen[0].url.toString()).toBe("https://vibit.example/api/v1/predict?asset=BTC&horizon=1h");
  });

  test("scan posts JSON", async () => {
    const { f, seen } = fakeFetch(() => ({ status: 201, body: { id: "scan_1", status: "done" } }));
    const c = createClient({ baseUrl: "https://vibit.example", fetch: f });
    const r = await c.scan([{ path: "A.sol", content: "contract A {}" }], "A");
    expect(r.id).toBe("scan_1");
    expect(seen[0].init.method).toBe("POST");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ name: "A", files: [{ path: "A.sol", content: "contract A {}" }] });
  });

  test("errors carry the server message and status", async () => {
    const { f } = fakeFetch(() => ({ status: 400, body: { error: "Unknown asset." } }));
    const c = createClient({ baseUrl: "https://vibit.example", fetch: f });
    const err = await c.brief("ZZZ").catch((e) => e);
    expect(err).toBeInstanceOf(VibitError);
    expect(err.message).toBe("Unknown asset.");
    expect(err.status).toBe(400);
  });

  test("runAgent posts to the agent's run route", async () => {
    const { f, seen } = fakeFetch(() => ({ body: { id: "run_1", agent: "atlas", decisions: [] } }));
    const c = createClient({ baseUrl: "https://vibit.example", fetch: f });
    const r = await c.runAgent("atlas");
    expect(r.agent).toBe("atlas");
    expect(seen[0].url.pathname).toBe("/api/v1/agents/atlas/run");
    expect(seen[0].init.method).toBe("POST");
  });

  test("rejects non-http base URLs", () => {
    expect(() => createClient({ baseUrl: "file:///etc" })).toThrow();
  });
});
