import type { FanPoint } from "@/lib/subnets/types";
import { money } from "./ui";

/** Forecast fan: 5–95% band, 20–80% band and the median, with the current price as a dashed line. */
export function FanChart({ points, spot, height = 220 }: { points: FanPoint[]; spot: number; height?: number }) {
  if (points.length < 2) return <p className="p-4 text-sm text-muted">Not enough points to draw.</p>;
  const W = 640;
  const H = height;
  const pad = { l: 8, r: 64, t: 12, b: 22 };
  const lo = Math.min(spot, ...points.map((p) => p.p05));
  const hi = Math.max(spot, ...points.map((p) => p.p95));
  const span = hi - lo || hi * 0.01 || 1;
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / span) * (H - pad.t - pad.b);
  const band = (a: keyof FanPoint, b: keyof FanPoint) =>
    `${points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[a] as number).toFixed(1)}`).join("")}${points
      .map((_, k) => {
        const i = points.length - 1 - k;
        return `L${x(i).toFixed(1)},${y(points[i][b] as number).toFixed(1)}`;
      })
      .join("")}Z`;
  const median = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.p50).toFixed(1)}`).join("");
  const last = points[points.length - 1];
  const label = (v: number, text: string, cls: string) => (
    <text x={W - pad.r + 6} y={y(v) + 3} className={`text-[10px] ${cls}`} fill="currentColor">
      {text} {money(v)}
    </text>
  );
  const tStart = new Date(points[0].t);
  const tEnd = new Date(last.t);
  const fmt = (d: Date) => d.toISOString().slice(11, 16) + " UTC";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full text-accent" role="img" aria-label={`Forecast from ${money(spot)}: median ${money(last.p50)}, 90% band ${money(last.p05)} to ${money(last.p95)}`}>
      <path d={band("p95", "p05")} fill="currentColor" opacity={0.12} />
      <path d={band("p80", "p20")} fill="currentColor" opacity={0.22} />
      <path d={median} fill="none" stroke="currentColor" strokeWidth={2} />
      <line x1={pad.l} x2={W - pad.r} y1={y(spot)} y2={y(spot)} stroke="var(--muted)" strokeDasharray="4 4" strokeWidth={1} />
      <g className="text-muted">
        {label(last.p95, "95%", "")}
        {label(last.p05, "5%", "")}
      </g>
      <g className="text-fg">{label(last.p50, "50%", "font-semibold")}</g>
      <text x={pad.l} y={H - 6} className="text-[10px]" fill="var(--muted)">
        {fmt(tStart)}
      </text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="text-[10px]" fill="var(--muted)">
        {fmt(tEnd)}
      </text>
    </svg>
  );
}

/** Horizontal stacked bar for long / flat / short shares. */
export function StanceBar({ long, flat, short }: { long: number; flat: number; short: number }) {
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface" role="img" aria-label={`${Math.round(long * 100)}% long, ${Math.round(flat * 100)}% flat, ${Math.round(short * 100)}% short`}>
      <span className="bg-ok" style={{ width: `${long * 100}%` }} />
      <span className="bg-edge" style={{ width: `${flat * 100}%` }} />
      <span className="bg-bad" style={{ width: `${short * 100}%` }} />
    </div>
  );
}

/** −100…+100 gauge as a centered bar. */
export function SignalBar({ score }: { score: number }) {
  const w = Math.min(50, (Math.abs(score) / 100) * 50);
  return (
    <div className="relative h-2.5 w-full rounded-full bg-surface" role="img" aria-label={`signal ${score}`}>
      <span className="absolute top-0 left-1/2 h-full w-px bg-edge" />
      <span className={`absolute top-0 h-full rounded-full ${score >= 0 ? "bg-ok" : "bg-bad"}`} style={score >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
    </div>
  );
}

/** Probability as a small filled bar. */
export function ProbBar({ p }: { p: number }) {
  return (
    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${Math.round(p * 100)}%`}>
      <span className={`block h-full ${p >= 0.5 ? "bg-bad" : p >= 0.2 ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.max(2, p * 100)}%` }} />
    </div>
  );
}
