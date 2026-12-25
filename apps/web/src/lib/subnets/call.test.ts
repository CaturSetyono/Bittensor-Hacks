import assert from "node:assert/strict";
import { store } from "../store";
import { memo, recordCall, sha256, stableJson, SubnetError } from "./call";

assert.equal(stableJson({ b: 1, a: [2, { d: 1, c: 2 }] }), stableJson({ a: [2, { c: 2, d: 1 }], b: 1 }), "key order does not change the hash input");
assert.match(sha256({ a: 1 }), /^sha256:[0-9a-f]{64}$/);
assert.equal(sha256({ a: 1, b: 2 }), sha256({ b: 2, a: 1 }));

await store.reset();
const ok = await recordCall({ subnet: "numinous", operation: "test", endpoint: "x", input: { q: 1 }, source: "mock" }, async () => ({ v: 42 }));
assert.equal(ok.data.v, 42);
assert.equal(ok.call.status, "ok");
assert.equal(ok.call.netuid, 6);
assert.equal(ok.call.inputHash, sha256({ q: 1 }));
assert.equal(ok.call.outputHash, sha256({ v: 42 }));
assert.equal((await store.call(ok.call.id))?.id, ok.call.id, "stored");

// A read is retried once.
let n = 0;
const flaky = await recordCall({ subnet: "synth", operation: "test", endpoint: "x", input: null, source: "mock" }, async () => {
  if (n++ === 0) throw new Error("first fails");
  return 1;
});
assert.equal(flaky.data, 1);
assert.equal(n, 2);

// A submit is not retried, and the failure is recorded.
let m = 0;
const err = await recordCall({ subnet: "bitsec", operation: "submit", endpoint: "x", input: null, source: "live", retry: false }, async () => {
  m++;
  throw new Error("boom");
}).catch((e) => e);
assert.ok(err instanceof SubnetError);
assert.equal(m, 1);
assert.equal(err.call.status, "error");
assert.equal(err.call.outputHash, null);
assert.equal((await store.calls({ subnet: "bitsec" }))[0].error, "boom");

// memo reuses results and drops failures.
let calls = 0;
const fn = () => recordCall({ subnet: "vanta", operation: "m", endpoint: "x", input: null, source: "mock" }, async () => ++calls);
const a = await memo("k1", 60_000, fn);
const b = await memo("k1", 60_000, fn);
assert.equal(a.call.id, b.call.id);
assert.equal(calls, 1);
await memo("k2", 60_000, () => Promise.reject(new Error("no"))).catch(() => null);
await new Promise((r) => setTimeout(r, 0));
const retried = await memo("k2", 60_000, fn);
assert.equal(retried.data, 2, "a failed result is not cached");

console.log("call ok");
