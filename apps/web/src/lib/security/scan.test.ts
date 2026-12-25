import assert from "node:assert/strict";
import { store } from "../store";
import { createScan, diffScans, refreshScan, ScanInputError, validateFiles } from "./scan";

delete process.env.VIBIT_BITSEC_WORKER_URL;
delete process.env.VIBIT_DATA;
await store.reset();

assert.throws(() => validateFiles([]), ScanInputError);
assert.throws(() => validateFiles("x"), ScanInputError);
assert.throws(() => validateFiles([{ path: "a.sol", content: "x".repeat(200_001) }]), ScanInputError);
assert.throws(() => validateFiles(Array.from({ length: 21 }, (_, i) => ({ path: `${i}.sol`, content: "contract A {}" }))), ScanInputError);
const files = validateFiles([{ path: "V.sol", content: "pragma solidity ^0.8.0;\ncontract V { function f(address n) public { require(tx.origin == n); } }" }]);
assert.equal(files.length, 1);

const s = await createScan("V", files);
assert.equal(s.engine, "heuristic");
assert.equal(s.status, "done");
assert.ok(s.findings.length > 0);
assert.ok(s.summary && s.summary.length > 0, "template summary in mock mode");
assert.match(s.sourceHash, /^sha256:/);
assert.ok(s.callIds.length >= 1);
assert.equal((await refreshScan(s.id))?.id, s.id);
assert.equal(await refreshScan("scan_missing"), null);

const d = diffScans(
  [{ id: "a", title: "A", severity: "high", description: "", file: "V.sol", line: 1, recommendation: "" }, { id: "b", title: "B", severity: "low", description: "", file: "V.sol", line: 2, recommendation: "" }],
  [{ id: "b", title: "B", severity: "low", description: "", file: "V.sol", line: 5, recommendation: "" }, { id: "c", title: "C", severity: "medium", description: "", file: "V.sol", line: 3, recommendation: "" }],
);
assert.deepEqual(d.fixed.map((f) => f.title), ["A"]);
assert.deepEqual(d.added.map((f) => f.title), ["C"]);
assert.deepEqual(d.unchanged.map((f) => f.title), ["B"], "a moved line is still the same finding");

console.log("scan ok");
