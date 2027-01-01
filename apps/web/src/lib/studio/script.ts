// vibit script: a small indicator language for the Studio chart. A program is a list of lines, each an
// assignment (`fast = ema(close, 9)`) or a call (`plot(fast, "EMA 9")`). Values are numbers, strings or series
// (one value per candle); arithmetic and comparisons work bar by bar and broadcast numbers over series.
// It is interpreted here, never passed to eval, and has hard limits on size and work.
import * as ta from "./indicators";
import type { Series } from "./indicators";

export type Bars = { time: number[]; open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
/** Subnet facts the script can read as `subnet.<name>` (numbers, or null when unknown). */
export type Facts = Record<string, number | null>;

export type Plot = { title: string; color: string | null; pane: string; values: Series; style: "line" | "histogram" };
export type HLine = { title: string; value: number; pane: string; color: string | null };
export type Marker = { title: string; dir: "up" | "down"; bars: number[] };
export type ScriptResult = { plots: Plot[]; hlines: HLine[]; markers: Marker[]; vars: string[] };

export class ScriptError extends Error {
  constructor(
    message: string,
    public line: number,
  ) {
    super(line > 0 ? `Line ${line}: ${message}` : message);
  }
}

const LIMITS = { chars: 6_000, lines: 200, plots: 24, window: 500, depth: 40 } as const;

// ---- Tokenizer ----

type Tok = { t: "num" | "str" | "id" | "op" | "nl" | "eof"; v: string; line: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = 1;
  const push = (t: Tok["t"], v: string) => out.push({ t, v, line });
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") {
      push("nl", "\n");
      line++;
      i++;
    } else if (c === " " || c === "\t" || c === "\r") i++;
    else if (c === "/" && src[i + 1] === "/") while (i < src.length && src[i] !== "\n") i++;
    else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new ScriptError(`Bad number`, line);
      push("num", m[0]);
      i += m[0].length;
    } else if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1);
      if (end < 0 || src.slice(i, end).includes("\n")) throw new ScriptError("Unclosed string", line);
      push("str", src.slice(i + 1, end));
      i = end + 1;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?/.exec(src.slice(i))!;
      push("id", m[0]);
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if ([">=", "<=", "==", "!=", "&&", "||"].includes(two)) {
        push("op", two);
        i += 2;
      } else if ("+-*/%()<>=,?:[]!".includes(c)) {
        push("op", c);
        i++;
      } else throw new ScriptError(`Unexpected character "${c}"`, line);
    }
  }
  push("eof", "");
  return out;
}

// ---- Parser ----

export type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "var"; name: string; line: number }
  | { k: "call"; name: string; args: Node[]; line: number }
  | { k: "un"; op: string; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node; line: number }
  | { k: "if"; c: Node; a: Node; b: Node }
  | { k: "hist"; a: Node; n: Node; line: number };
export type Stmt = { k: "set"; name: string; e: Node; line: number } | { k: "expr"; e: Node; line: number };

const PREC: Record<string, number> = { "||": 1, or: 1, "&&": 2, and: 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 };

export function parse(src: string): Stmt[] {
  if (src.length > LIMITS.chars) throw new ScriptError(`Script is longer than ${LIMITS.chars} characters`, 0);
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const isOp = (v: string) => peek().t === "op" && peek().v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ScriptError(`Expected "${v}"`, peek().line);
    next();
  };

  const primary = (depth: number): Node => {
    if (depth > LIMITS.depth) throw new ScriptError("Expression is nested too deeply", peek().line);
    const t = next();
    if (t.t === "num") return { k: "num", v: Number(t.v) };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "op" && t.v === "(") {
      const e = expr(depth + 1);
      expect(")");
      return e;
    }
    if (t.t === "op" && (t.v === "-" || t.v === "!")) return { k: "un", op: t.v, a: postfix(primary(depth + 1), depth) };
    if (t.t === "id" && t.v === "not") return { k: "un", op: "!", a: postfix(primary(depth + 1), depth) };
    if (t.t === "id") {
      if (isOp("(")) {
        next();
        const args: Node[] = [];
        if (!isOp(")")) {
          do args.push(expr(depth + 1));
          while (isOp(",") && next());
        }
        expect(")");
        return { k: "call", name: t.v, args, line: t.line };
      }
      return { k: "var", name: t.v, line: t.line };
    }
    throw new ScriptError(t.t === "eof" || t.t === "nl" ? "Unexpected end of line" : `Unexpected "${t.v}"`, t.line);
  };
  const postfix = (n: Node, depth: number): Node => {
    while (isOp("[")) {
      const line = next().line;
      const i = expr(depth + 1);
      expect("]");
      n = { k: "hist", a: n, n: i, line };
    }
    return n;
  };
  const opOf = (t: Tok) => (t.t === "op" && t.v in PREC ? t.v : t.t === "id" && (t.v === "and" || t.v === "or") ? t.v : null);
  const binary = (min: number, depth: number): Node => {
    let a = postfix(primary(depth), depth);
    for (;;) {
      const op = opOf(peek());
      if (!op || PREC[op] < min) return a;
      const line = next().line;
      const b = binary(PREC[op] + 1, depth + 1);
      a = { k: "bin", op: op === "and" ? "&&" : op === "or" ? "||" : op, a, b, line };
    }
  };
  const expr = (depth = 0): Node => {
    const c = binary(1, depth);
    if (!isOp("?")) return c;
    next();
    const a = expr(depth + 1);
    expect(":");
    return { k: "if", c, a, b: expr(depth + 1) };
  };

  const out: Stmt[] = [];
  while (peek().t !== "eof") {
    if (peek().t === "nl") {
      next();
      continue;
    }
    const line = peek().line;
    if (peek().t === "id" && toks[p + 1].t === "op" && toks[p + 1].v === "=") {
      const name = next().v;
      if (name.includes(".") || RESERVED.has(name)) throw new ScriptError(`"${name}" cannot be assigned`, line);
      next();
      out.push({ k: "set", name, e: expr(), line });
    } else out.push({ k: "expr", e: expr(), line });
    if (peek().t !== "nl" && peek().t !== "eof") throw new ScriptError(`Unexpected "${peek().v}"`, peek().line);
    if (out.length > LIMITS.lines) throw new ScriptError(`More than ${LIMITS.lines} statements`, line);
  }
  return out;
}

const RESERVED = new Set(["open", "high", "low", "close", "volume", "hl2", "hlc3", "bar_index", "and", "or", "not", "na"]);

// ---- Evaluator ----

type Val = number | string | Series | null;
const isSeries = (v: Val): v is Series => Array.isArray(v);

export const FUNCTIONS: { name: string; sig: string; doc: string }[] = [
  { name: "sma", sig: "sma(src, len)", doc: "Simple moving average" },
  { name: "ema", sig: "ema(src, len)", doc: "Exponential moving average" },
  { name: "rsi", sig: "rsi(src, len = 14)", doc: "Relative strength index, 0 to 100" },
  { name: "stdev", sig: "stdev(src, len)", doc: "Standard deviation" },
  { name: "bb_upper", sig: "bb_upper(src, len = 20, mult = 2)", doc: "Upper Bollinger band" },
  { name: "bb_lower", sig: "bb_lower(src, len = 20, mult = 2)", doc: "Lower Bollinger band" },
  { name: "macd", sig: "macd(src, fast = 12, slow = 26)", doc: "MACD line" },
  { name: "macd_signal", sig: "macd_signal(src, fast = 12, slow = 26, sig = 9)", doc: "MACD signal line" },
  { name: "vwap", sig: "vwap()", doc: "Volume-weighted average price since the first bar" },
  { name: "highest", sig: "highest(src, len)", doc: "Highest value over len bars" },
  { name: "lowest", sig: "lowest(src, len)", doc: "Lowest value over len bars" },
  { name: "change", sig: "change(src, len = 1)", doc: "src − src[len]" },
  { name: "crossover", sig: "crossover(a, b)", doc: "1 on the bar a crosses above b" },
  { name: "crossunder", sig: "crossunder(a, b)", doc: "1 on the bar a crosses below b" },
  { name: "abs", sig: "abs(x)", doc: "Absolute value" },
  { name: "min", sig: "min(a, b)", doc: "Smaller of two values" },
  { name: "max", sig: "max(a, b)", doc: "Larger of two values" },
  { name: "nz", sig: "nz(x, fill = 0)", doc: "Replaces missing values" },
  { name: "plot", sig: 'plot(series, "title", "color", "pane")', doc: 'Draws a line. pane "price" (default) or a name for a pane below' },
  { name: "histogram", sig: 'histogram(series, "title", "color", "pane")', doc: "Draws bars from zero, in a pane below" },
  { name: "hline", sig: 'hline(value, "title", "pane", "color")', doc: "Horizontal reference line" },
  { name: "signal", sig: 'signal(condition, "title", "up" | "down")', doc: "Marks every bar where the condition is true" },
];

export const VARIABLES = ["open", "high", "low", "close", "volume", "hl2", "hlc3", "bar_index"];

export function run(src: string, bars: Bars, facts: Facts = {}): ScriptResult {
  const prog = parse(src);
  const n = bars.close.length;
  const env = new Map<string, Val>();
  const out: ScriptResult = { plots: [], hlines: [], markers: [], vars: [] };
  const builtins: Record<string, Val> = {
    open: bars.open,
    high: bars.high,
    low: bars.low,
    close: bars.close,
    volume: bars.volume,
    hl2: bars.high.map((h, i) => (h + bars.low[i]) / 2),
    hlc3: bars.high.map((h, i) => (h + bars.low[i] + bars.close[i]) / 3),
    bar_index: Array.from({ length: n }, (_, i) => i),
    na: null,
  };

  const lift = (v: Val, line: number): Series => {
    if (isSeries(v)) return v;
    if (typeof v === "string") throw new ScriptError("A string cannot be used as a number", line);
    return new Array(n).fill(v);
  };
  const num = (v: Val, line: number, what: string): number => {
    if (typeof v !== "number" || !Number.isFinite(v)) throw new ScriptError(`${what} must be a number`, line);
    return v;
  };
  const len = (v: Val | undefined, line: number, fallback?: number): number => {
    if (v === undefined && fallback !== undefined) return fallback;
    const x = Math.round(num(v ?? null, line, "Length"));
    if (x < 1 || x > LIMITS.window) throw new ScriptError(`Length must be between 1 and ${LIMITS.window}`, line);
    return x;
  };
  const str = (v: Val | undefined, line: number, fallback: string | null): string | null => {
    if (v === undefined || v === null) return fallback;
    if (typeof v !== "string") throw new ScriptError("Expected a string", line);
    return v;
  };
  const zip = (a: Val, b: Val, f: (x: number, y: number) => number | null, line: number): Val => {
    if (!isSeries(a) && !isSeries(b)) {
      if (a === null || b === null) return null;
      return f(num(a, line, "Value"), num(b, line, "Value"));
    }
    const xa = lift(a, line);
    const xb = lift(b, line);
    return xa.map((x, i) => (x === null || xb[i] === null ? null : f(x, xb[i] as number)));
  };
  const map = (a: Val, f: (x: number) => number | null, line: number): Val => (isSeries(a) ? a.map((x) => (x === null ? null : f(x))) : a === null ? null : f(num(a, line, "Value")));
  const clean = (x: number | null) => (x === null || !Number.isFinite(x) ? null : x);

  const BIN: Record<string, (x: number, y: number) => number | null> = {
    "+": (x, y) => x + y,
    "-": (x, y) => x - y,
    "*": (x, y) => x * y,
    "/": (x, y) => (y === 0 ? null : x / y),
    "%": (x, y) => (y === 0 ? null : x % y),
    "<": (x, y) => +(x < y),
    ">": (x, y) => +(x > y),
    "<=": (x, y) => +(x <= y),
    ">=": (x, y) => +(x >= y),
    "==": (x, y) => +(x === y),
    "!=": (x, y) => +(x !== y),
    "&&": (x, y) => +(x !== 0 && y !== 0),
    "||": (x, y) => +(x !== 0 || y !== 0),
  };

  const call = (name: string, args: Val[], line: number): Val => {
    const a = (i: number) => lift(args[i] ?? null, line);
    const need = (k: number) => {
      if (args.length < k) throw new ScriptError(`${name}() needs ${k} argument${k === 1 ? "" : "s"}`, line);
    };
    switch (name) {
      case "sma":
      case "ema":
      case "stdev":
      case "highest":
      case "lowest":
        need(2);
        return ta[name](a(0), len(args[1], line));
      case "rsi":
        need(1);
        return ta.rsi(a(0), len(args[1], line, 14));
      case "bb_upper":
      case "bb_lower": {
        need(1);
        const b = ta.bollinger(a(0), len(args[1], line, 20), args[2] === undefined ? 2 : num(args[2], line, "Multiplier"));
        return name === "bb_upper" ? b.upper : b.lower;
      }
      case "macd":
      case "macd_signal": {
        need(1);
        const m = ta.macd(a(0), len(args[1], line, 12), len(args[2], line, 26), len(args[3], line, 9));
        return name === "macd" ? m.macd : m.signal;
      }
      case "vwap":
        return ta.vwap(bars.high, bars.low, bars.close, bars.volume);
      case "change": {
        need(1);
        const k = len(args[1], line, 1);
        const s = a(0);
        return s.map((v, i) => (i < k || v === null || s[i - k] === null ? null : v - (s[i - k] as number)));
      }
      case "crossover":
      case "crossunder":
        need(2);
        return ta[name](a(0), a(1));
      case "abs":
        need(1);
        return map(args[0], Math.abs, line);
      case "min":
      case "max":
        need(2);
        return zip(args[0], args[1], name === "min" ? Math.min : Math.max, line);
      case "nz": {
        need(1);
        const fill = args[1] === undefined ? 0 : num(args[1], line, "Fill value");
        return isSeries(args[0]) ? args[0].map((v) => v ?? fill) : (args[0] ?? fill);
      }
      case "plot":
      case "histogram": {
        need(1);
        if (out.plots.length >= LIMITS.plots) throw new ScriptError(`More than ${LIMITS.plots} plots`, line);
        const pane = str(args[3], line, name === "histogram" ? "lower" : "price")!;
        out.plots.push({ values: a(0).map(clean), title: str(args[1], line, `Plot ${out.plots.length + 1}`)!, color: str(args[2], line, null), pane, style: name === "plot" ? "line" : "histogram" });
        return null;
      }
      case "hline":
        need(1);
        out.hlines.push({ value: num(args[0], line, "hline value"), title: str(args[1], line, "")!, pane: str(args[2], line, "price")!, color: str(args[3], line, null) });
        return null;
      case "signal": {
        need(1);
        const dir = str(args[2], line, "up");
        if (dir !== "up" && dir !== "down") throw new ScriptError('signal() direction must be "up" or "down"', line);
        const c = a(0);
        out.markers.push({ title: str(args[1], line, "Signal")!, dir, bars: c.flatMap((v, i) => (v ? [i] : [])) });
        return null;
      }
    }
    throw new ScriptError(`Unknown function ${name}()`, line);
  };

  const ev = (e: Node): Val => {
    switch (e.k) {
      case "num":
        return e.v;
      case "str":
        return e.v;
      case "var": {
        if (env.has(e.name)) return env.get(e.name)!;
        if (Object.hasOwn(builtins, e.name)) return builtins[e.name];
        if (e.name.startsWith("subnet.")) {
          const key = e.name.slice(7);
          if (!Object.hasOwn(facts, key)) throw new ScriptError(`Unknown subnet fact "${key}". Known: ${Object.keys(facts).join(", ")}`, e.line);
          return facts[key];
        }
        throw new ScriptError(`Unknown name "${e.name}"`, e.line);
      }
      case "call":
        return call(e.name, e.args.map(ev), e.line);
      case "un": {
        const v = ev(e.a);
        return map(v, e.op === "-" ? (x) => -x : (x) => +(x === 0), 0);
      }
      case "bin":
        return zip(ev(e.a), ev(e.b), (x, y) => clean(BIN[e.op](x, y)), e.line);
      case "if": {
        const c = ev(e.c);
        const a = ev(e.a);
        const b = ev(e.b);
        if (!isSeries(c) && !isSeries(a) && !isSeries(b)) return c ? a : b;
        const [xc, xa, xb] = [lift(c, 0), lift(a, 0), lift(b, 0)];
        return xc.map((v, i) => (v ? xa[i] : xb[i]));
      }
      case "hist": {
        const k = Math.round(num(ev(e.n), e.line, "History offset"));
        if (k < 0 || k > LIMITS.window) throw new ScriptError(`History offset must be between 0 and ${LIMITS.window}`, e.line);
        const s = lift(ev(e.a), e.line);
        return s.map((_, i) => (i - k >= 0 ? s[i - k] : null));
      }
    }
  };

  for (const s of prog) {
    const v = ev(s.e);
    if (s.k === "set") {
      env.set(s.name, v);
      if (!out.vars.includes(s.name)) out.vars.push(s.name);
    }
  }
  return out;
}

export const EXAMPLES: { name: string; code: string }[] = [
  {
    name: "EMA cross",
    code: `// Two moving averages and the bars where they cross
fast = ema(close, 9)
slow = ema(close, 21)
plot(fast, "EMA 9", "#4ade80")
plot(slow, "EMA 21", "#f59e0b")
signal(crossover(fast, slow), "Cross up", "up")
signal(crossunder(fast, slow), "Cross down", "down")`,
  },
  {
    name: "RSI + bands",
    code: `// Bollinger bands on price, RSI in its own pane
plot(bb_upper(close, 20, 2), "BB upper", "#60a5fa")
plot(bb_lower(close, 20, 2), "BB lower", "#60a5fa")
r = rsi(close, 14)
plot(r, "RSI 14", "#a78bfa", "RSI")
hline(70, "Overbought", "RSI")
hline(30, "Oversold", "RSI")
signal(crossover(r, 30), "RSI leaves oversold", "up")
signal(crossunder(r, 70), "RSI leaves overbought", "down")`,
  },
  {
    name: "Subnet risk gate",
    code: `// Buy signals only while the subnet's own risk scores allow it.
// subnet.structural and subnet.governance are 0..100 (higher is safer).
safe = subnet.structural >= 60 and subnet.governance >= 60
trend = ema(close, 12) > ema(close, 48)
dip = close < bb_lower(close, 20, 2)
plot(ema(close, 48), "EMA 48", "#f59e0b")
signal(safe and trend and dip, "Dip in an uptrend", "up")
signal(crossunder(close, lowest(close, 24)[1]), "New 24-bar low", "down")`,
  },
  {
    name: "MACD",
    code: `m = macd(close, 12, 26)
s = macd_signal(close, 12, 26, 9)
histogram(m - s, "Histogram", "#64748b", "MACD")
plot(m, "MACD", "#38bdf8", "MACD")
plot(s, "Signal", "#f97316", "MACD")
hline(0, "", "MACD")
signal(crossover(m, s), "MACD cross up", "up")`,
  },
];
