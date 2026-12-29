// Small display pieces shared by the market pages (server and client safe).
import type { Level } from "@/lib/market/risk";

export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(a >= 100 ? 0 : 2);
}

export const tao = (p: number) => (p >= 1 ? p.toFixed(4) : p.toFixed(6));

export function Delta({ v, className = "text-xs" }: { v: number | null | undefined; className?: string }) {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className={`font-mono text-muted ${className}`}>—</span>;
  const tone = v > 0.005 ? "text-ok" : v < -0.005 ? "text-bad" : "text-muted";
  return (
    <span className={`font-mono tabular-nums ${tone} ${className}`}>
      {v > 0 ? "+" : ""}
      {v.toFixed(2)}%
    </span>
  );
}

export { SubnetMark } from "./subnet-mark";

export function LevelPill({ score, level }: { score: number; level: Level }) {
  const cls = level === "high" ? "bg-bad-soft text-bad" : level === "elevated" ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok";
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${cls}`} title={`${level} risk`}>
      {score}
    </span>
  );
}

/** −100..100 as a centred bar. */
export function SignalBar({ v }: { v: number }) {
  const w = Math.min(50, Math.abs(v) / 2);
  return (
    <div className="flex items-center justify-end gap-2" title={`Signal ${v}`}>
      <div className="relative h-1.5 w-14 rounded-full bg-surface">
        <span className="absolute top-0 left-1/2 h-1.5 w-px bg-edge" />
        <span className={`absolute top-0 h-1.5 rounded-full ${v >= 0 ? "bg-ok" : "bg-bad"}`} style={v >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
      </div>
      <span className={`w-8 text-right font-mono text-[11px] tabular-nums ${v > 0 ? "text-ok" : v < 0 ? "text-bad" : "text-muted"}`}>
        {v > 0 ? "+" : ""}
        {v}
      </span>
    </div>
  );
}

export function Spark({ points, up, w = 96, h = 28 }: { points: number[]; up: boolean; w?: number; h?: number }) {
  if (points.length < 2) return <span className="block text-right text-muted">—</span>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * w).toFixed(1)},${(h - 2 - ((p - min) / span) * (h - 4)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className={`ml-auto block ${up ? "text-ok" : "text-bad"}`} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function MarketSourceNote({ source, fetchedAt }: { source: "live" | "mock"; fetchedAt: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-muted" title="Taoswap is a trading front end, not a Bittensor subnet">
      <span className={`rounded px-1 py-px text-[10px] font-semibold uppercase ${source === "live" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{source}</span>
      Market data · Taoswap API · not a subnet
      <span className="font-mono">{fetchedAt.slice(11, 16)} UTC</span>
    </span>
  );
}
