"use client";

import { useState } from "react";
import type { Rating, RatingGroup, Vote } from "@/lib/studio/analysis";
import { labelOf } from "@/lib/studio/analysis";
import { formatPrice } from "@/components/ui/market-chart-utils/chart-engine";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { from: -1, to: -0.5, color: "var(--bad)" },
  { from: -0.5, to: -0.1, color: "color-mix(in oklab, var(--bad) 55%, var(--surface))" },
  { from: -0.1, to: 0.1, color: "var(--edge)" },
  { from: 0.1, to: 0.5, color: "color-mix(in oklab, var(--ok) 55%, var(--surface))" },
  { from: 0.5, to: 1, color: "var(--ok)" },
];

const toneOf = (score: number) => (score < -0.1 ? "text-bad" : score > 0.1 ? "text-ok" : "text-muted");
const VOTE = { bull: { t: "Bullish", c: "bg-ok-soft text-ok" }, bear: { t: "Bearish", c: "bg-bad-soft text-bad" }, neutral: { t: "Neutral", c: "bg-surface text-muted" } } satisfies Record<Vote, { t: string; c: string }>;

/** Half-circle gauge from −1 (strong bearish) to +1 (strong bullish). */
export function Gauge({ score, size = 200 }: { score: number; size?: number }) {
  const r = size / 2 - 14;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const pt = (v: number, rr = r) => {
    const a = Math.PI * (1 - (v + 1) / 2);
    return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)] as const;
  };
  const arc = (a: number, b: number) => {
    const [x1, y1] = pt(a);
    const [x2, y2] = pt(b);
    return `M${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2}`;
  };
  const s = Math.max(-1, Math.min(1, score));
  const [nx, ny] = pt(s, r - 18);
  return (
    <svg viewBox={`0 0 ${size} ${size / 2 + 22}`} className="w-full" role="img" aria-label={`Technical rating ${labelOf(s)}`}>
      {SEGMENTS.map((g) => (
        <path key={g.from} d={arc(g.from + 0.015, g.to - 0.015)} fill="none" stroke={g.color} strokeWidth={10} strokeLinecap="round" />
      ))}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--fg)" strokeWidth={3} strokeLinecap="round" style={{ transition: "all 500ms cubic-bezier(.2,.8,.2,1)" }} />
      <circle cx={cx} cy={cy} r={6} fill="var(--fg)" />
      <circle cx={cx} cy={cy} r={2.5} fill="var(--panel)" />
      <text x={14} y={cy + 16} fontSize={9} className="fill-muted">
        Strong bear
      </text>
      <text x={size - 14} y={cy + 16} fontSize={9} textAnchor="end" className="fill-muted">
        Strong bull
      </text>
    </svg>
  );
}

function Counts({ g }: { g: RatingGroup }) {
  return (
    <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
      <div className="rounded-md bg-bad-soft py-1 text-bad">
        <div className="text-sm font-semibold">{g.bear}</div>Bearish
      </div>
      <div className="rounded-md bg-surface py-1 text-muted">
        <div className="text-sm font-semibold">{g.neutral}</div>Neutral
      </div>
      <div className="rounded-md bg-ok-soft py-1 text-ok">
        <div className="text-sm font-semibold">{g.bull}</div>Bullish
      </div>
    </div>
  );
}

/** Technical rating card: gauge, vote counts and the votes of every study. */
export function RatingCard({ rating }: { rating: Rating }) {
  const [tab, setTab] = useState<"summary" | "ma" | "osc">("summary");
  const g = tab === "ma" ? rating.ma : tab === "osc" ? rating.osc : null;
  const total: RatingGroup = { bull: rating.ma.bull + rating.osc.bull, bear: rating.ma.bear + rating.osc.bear, neutral: rating.ma.neutral + rating.osc.neutral, score: rating.score, items: [] };
  return (
    <div className="border-b border-line p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold">Technical rating</h2>
        <div className="flex rounded-md bg-surface p-0.5 text-[10px]">
          {(
            [
              ["summary", "Summary"],
              ["ma", "MAs"],
              ["osc", "Oscillators"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={cn("rounded px-1.5 py-0.5", tab === k ? "bg-panel font-semibold text-fg shadow-sm" : "text-muted hover:text-fg")}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-1 max-w-[230px]">
        <Gauge score={g ? g.score : rating.score} />
      </div>
      <div className={cn("-mt-1 mb-2 text-center text-lg font-semibold tracking-tight", toneOf(g ? g.score : rating.score))}>{labelOf(g ? g.score : rating.score)}</div>
      <Counts g={g ?? total} />
      {g && (
        <ul className="mt-2 space-y-1">
          {g.items.map((i) => (
            <li key={i.name} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted">{i.name}</span>
              <span className="flex items-center gap-2">
                <span className="font-code">{i.value === null ? "—" : formatPrice(i.value)}</span>
                <span className={cn("w-14 rounded px-1 py-px text-center text-[10px] font-medium", i.value === null ? VOTE.neutral.c : VOTE[i.vote].c)}>{i.value === null ? "n/a" : VOTE[i.vote].t}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[10px] leading-snug text-muted">From price and volume on this chart only. Read it next to the subnet facts below; it is not advice.</p>
    </div>
  );
}
