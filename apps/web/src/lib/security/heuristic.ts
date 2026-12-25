// Offline Solidity checks used when no Bitsec worker is configured (VIBIT_DATA=mock, or VIBIT_BITSEC_WORKER_URL unset).
// These are simple pattern rules, not a subnet result: reports made with them are labeled engine "heuristic".
import type { Finding, Severity } from "../subnets/types";

export type SourceFile = { path: string; content: string };

type Rule = {
  id: string;
  title: string;
  severity: Severity;
  test: (line: string, ctx: { lines: string[]; i: number; file: SourceFile }) => boolean;
  description: string;
  recommendation: string;
};

const stripComment = (l: string) => l.replace(/\/\/.*$/, "");

/** Blanks out // and /* *\/ comments, keeping string literals and every newline, so line numbers stay right. */
export function stripComments(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** The body of the function that contains line i, as [start, end] line indexes, found by brace counting. */
function functionRange(lines: string[], i: number): [number, number] | null {
  let start = -1;
  for (let k = i; k >= 0; k--) {
    if (/\bfunction\b/.test(lines[k])) {
      start = k;
      break;
    }
  }
  if (start < 0) return null;
  let depth = 0;
  let opened = false;
  for (let k = start; k < lines.length; k++) {
    for (const ch of stripComment(lines[k])) {
      if (ch === "{") {
        depth++;
        opened = true;
      } else if (ch === "}") depth--;
    }
    if (opened && depth <= 0) return [start, k];
  }
  return [start, lines.length - 1];
}

const RULES: Rule[] = [
  {
    id: "tx-origin",
    title: "Authorization with tx.origin",
    severity: "high",
    test: (l) => /\btx\.origin\b/.test(l) && /(==|!=|require)/.test(l),
    description: "tx.origin is the account that started the transaction, not the direct caller. A malicious contract the owner calls can pass this check.",
    recommendation: "Use msg.sender for authorization.",
  },
  {
    id: "delegatecall",
    title: "delegatecall to a possibly untrusted target",
    severity: "high",
    test: (l) => /\.delegatecall\s*\(/.test(l),
    description: "delegatecall runs foreign code with this contract's storage and balance. If the target can be chosen by a caller, they can take over the contract.",
    recommendation: "Only delegatecall to fixed, audited implementations, and restrict who can change the target.",
  },
  {
    id: "reentrancy",
    title: "State updated after an external call (possible reentrancy)",
    severity: "high",
    test: (l, { lines, i }) => {
      if (!/\.call\s*\{\s*value\s*:/.test(l) && !/\.transfer\s*\(|\.send\s*\(/.test(l)) return false;
      const range = functionRange(lines, i);
      if (!range) return false;
      const body = lines.slice(range[0], range[1] + 1).join("\n");
      if (/nonReentrant/.test(body)) return false;
      return lines.slice(i + 1, range[1] + 1).some((x) => /^\s*\w+(\[[^\]]+\])*\s*(=|-=|\+=)\s*[^=]/.test(stripComment(x)));
    },
    description: "The function sends value or calls out before it finishes updating its own state. The callee can re-enter and act on the old state.",
    recommendation: "Follow checks-effects-interactions: update balances before the external call, or add a reentrancy guard.",
  },
  {
    id: "unchecked-call",
    title: "Return value of a low-level call not checked",
    severity: "medium",
    test: (l) => /\.call\s*[({]/.test(l) && !/\(\s*bool\b/.test(l) && !/require\s*\(/.test(l) && !/=\s*[^;]*\.call/.test(l),
    description: "A low-level call that fails returns false instead of reverting. Ignoring it lets the function continue as if the call succeeded.",
    recommendation: "Capture the success flag and require it, or use a safe wrapper.",
  },
  {
    id: "selfdestruct",
    title: "selfdestruct present",
    severity: "medium",
    test: (l) => /\bselfdestruct\s*\(|\bsuicide\s*\(/.test(l),
    description: "selfdestruct can remove the contract's code and send its balance away. It is deprecated and its behavior changed after the Cancun upgrade.",
    recommendation: "Remove it, or make sure only a timelocked owner can reach it.",
  },
  {
    id: "weak-randomness",
    title: "Randomness from block values",
    severity: "medium",
    test: (l) => /(block\.(timestamp|number|prevrandao|difficulty)|blockhash\s*\()/.test(l) && /(keccak256|%|random)/i.test(l),
    description: "Block values are known to or influenced by block producers, so they are not a safe source of randomness.",
    recommendation: "Use a verifiable randomness source (for example a VRF), or commit-reveal.",
  },
  {
    id: "unprotected-sensitive",
    title: "Sensitive function without visible access control",
    severity: "medium",
    test: (l, { lines, i }) => {
      if (!/function\s+(withdraw\w*|mint\w*|burn\w*|set\w+|transferOwnership|upgrade\w*|pause|unpause|initialize)\s*\(/i.test(l)) return false;
      if (!/\b(public|external)\b/.test(l)) return false;
      const range = functionRange(lines, i);
      const head = lines.slice(i, Math.min(i + 3, lines.length)).join(" ");
      const body = range ? lines.slice(range[0], range[1] + 1).join("\n") : head;
      return !/(only\w+|require\s*\(\s*msg\.sender|_checkOwner|hasRole|auth\b|whenNotPaused\s+only)/.test(head + body);
    },
    description: "A function that changes ownership, supply, funds or configuration is public and shows no owner or role check.",
    recommendation: "Add an access modifier (onlyOwner, a role check) or document why anyone may call it.",
  },
  {
    id: "old-compiler",
    title: "Compiler older than 0.8 (no built-in overflow checks)",
    severity: "medium",
    test: (l) => /pragma\s+solidity\s*[\^>=<~ ]*0\.[4-7]\./.test(l),
    description: "Before Solidity 0.8, arithmetic wraps silently on overflow unless a library like SafeMath is used everywhere.",
    recommendation: "Upgrade to 0.8.x, or confirm every arithmetic operation uses SafeMath.",
  },
  {
    id: "ecrecover",
    title: "ecrecover result not checked against zero",
    severity: "low",
    test: (l, { lines, i }) => /\becrecover\s*\(/.test(l) && !lines.slice(i, i + 4).join(" ").includes("address(0)"),
    description: "ecrecover returns address(0) for an invalid signature. If that is compared to an unset address, an invalid signature passes.",
    recommendation: "Require the recovered address is not zero, or use OpenZeppelin ECDSA.",
  },
  {
    id: "floating-pragma",
    title: "Floating pragma",
    severity: "info",
    test: (l) => /pragma\s+solidity\s*\^/.test(l),
    description: "The contract may compile with a newer compiler than the one it was tested with.",
    recommendation: "Pin the compiler version for deployment.",
  },
];

export function heuristicScan(files: SourceFile[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of files) {
    const lines = stripComments(file.content).split(/\r?\n/);
    lines.forEach((raw, i) => {
      const line = stripComment(raw);
      if (!line.trim()) return;
      for (const rule of RULES) {
        if (rule.test(line, { lines, i, file })) {
          findings.push({
            id: `${rule.id}:${file.path}:${i + 1}`,
            title: rule.title,
            severity: rule.severity,
            description: rule.description,
            file: file.path,
            line: i + 1,
            recommendation: rule.recommendation,
          });
        }
      }
    });
  }
  return findings;
}

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
export const sortFindings = (f: Finding[]) => [...f].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
