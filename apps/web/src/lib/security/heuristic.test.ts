import assert from "node:assert/strict";
import { heuristicScan, sortFindings } from "./heuristic";

const vuln = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
contract Vault {
  mapping(address => uint256) public balances;
  address owner;
  function withdraw(uint256 amount) external {
    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok);
    balances[msg.sender] -= amount;
  }
  function setOwner(address n) public {
    require(tx.origin == owner);
    owner = n;
  }
  function kill() public { selfdestruct(payable(msg.sender)); }
  function roll() public view returns (uint) { return uint(keccak256(abi.encodePacked(block.timestamp))) % 6; }
}`;
const findings = heuristicScan([{ path: "Vault.sol", content: vuln }]);
const ids = new Set(findings.map((f) => f.id.split(":")[0]));
for (const rule of ["tx-origin", "reentrancy", "selfdestruct", "weak-randomness"]) assert.ok([...ids].some((i) => i.includes(rule)), `${rule} found; got ${[...ids].join(", ")}`);
for (const f of findings) {
  assert.equal(f.file, "Vault.sol");
  assert.ok(f.line == null || (f.line >= 1 && f.line <= vuln.split("\n").length));
  assert.ok(f.recommendation.length > 0);
}

const clean = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
contract Counter {
  uint256 public n;
  function inc() external { n += 1; }
}`;
const none = heuristicScan([{ path: "Counter.sol", content: clean }]);
assert.ok(none.every((f) => f.severity === "low" || f.severity === "info"), `clean contract has no serious findings: ${none.map((f) => f.id).join(", ")}`);

// Comments do not trigger rules.
const commented = heuristicScan([{ path: "C.sol", content: "pragma solidity 0.8.24;\ncontract C {\n  // tx.origin == owner\n  /* selfdestruct(x); */\n}" }]);
assert.ok(!commented.some((f) => f.id.includes("tx-origin") || f.id.includes("selfdestruct")), "comments ignored");

const sorted = sortFindings(findings);
const order = ["critical", "high", "medium", "low", "info"];
for (let i = 1; i < sorted.length; i++) assert.ok(order.indexOf(sorted[i - 1].severity) <= order.indexOf(sorted[i].severity));

console.log("heuristic ok");
