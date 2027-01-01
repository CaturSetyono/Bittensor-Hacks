"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { DATE_SHORT, formatAxisPrice, formatPrice, niceTicks, TIME_FULL, TIME_SHORT } from "@/components/ui/market-chart-utils/chart-engine";
import { Icon } from "@/components/icons";
import type { Level, Pattern } from "@/lib/studio/analysis";
import type { Series } from "@/lib/studio/indicators";
import type { HLine, Marker, Plot } from "@/lib/studio/script";

export type Bar = { t: number; open: number; high: number; low: number; close: number; volume: number };
export type ChartStyle = "candles" | "hollow" | "heikin" | "line" | "area";
/** Shaded band between two series (Bollinger bands). */
export type Fill = { upper: Series; lower: Series; color: string; pane: string };
/** Fill between a fast and a slow line, green while fast is above, red below. */
export type Cloud = { a: Series; b: Series };

const AXIS_W = 72;
const TIME_H = 26;
const PANE_H = 120;
const PAD = 12;
export const PALETTE = ["#4c8dff", "#f5b947", "#a78bfa", "#2dd4bf", "#f472b6", "#fb923c", "#94a3b8", "#4ad685"];

type Pane = { name: string; top: number; height: number; lo: number; hi: number; plots: Plot[]; hlines: HLine[]; fills: Fill[] };

function useElementSize<T extends HTMLElement>(): [React.RefCallback<T>, { w: number; h: number }] {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const obs = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    obs.current?.disconnect();
    if (!el) return;
    const r = el.getBoundingClientRect();
    setSize({ w: r.width, h: r.height });
    obs.current = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    obs.current.observe(el);
  }, []);
  return [ref, size];
}

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

function extend(values: Iterable<number | null>, into: [number, number]) {
  for (const v of values) {
    if (!finite(v)) continue;
    if (v < into[0]) into[0] = v;
    if (v > into[1]) into[1] = v;
  }
}

/** Path through the visible points of a series, broken where values are missing. */
function linePath(s: Series, from: number, to: number, x: (i: number) => number, y: (v: number) => number): string {
  let d = "";
  let pen = false;
  for (let i = from; i < to; i++) {
    const v = s[i];
    if (!finite(v)) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Closed shapes between two series over each run where both exist. */
function bandPaths(a: Series, b: Series, from: number, to: number, x: (i: number) => number, y: (v: number) => number): string[] {
  const out: string[] = [];
  let run: number[] = [];
  const flush = () => {
    if (run.length > 1) out.push(`M${run.map((i) => `${x(i).toFixed(1)},${y(a[i] as number).toFixed(1)}`).join("L")}L${[...run].reverse().map((i) => `${x(i).toFixed(1)},${y(b[i] as number).toFixed(1)}`).join("L")}Z`);
    run = [];
  };
  for (let i = from; i < to; i++) {
    if (finite(a[i]) && finite(b[i])) run.push(i);
    else flush();
  }
  flush();
  return out;
}

/**
 * Multi-pane price chart for the Studio: candles (solid, hollow or Heikin Ashi), line or area with volume,
 * indicator lines, bands and trend clouds, a trend background, support and resistance, candle patterns and
 * signal marks, with a crosshair and a floating bar card. Drag to pan, scroll to zoom, double-click to reset.
 */
export function StudioChart({
  bars,
  style,
  plots,
  hlines,
  markers,
  fills = [],
  clouds = [],
  regime = null,
  levels = [],
  patterns = [],
  showVolume,
  symbol,
  name,
  resolution,
}: {
  bars: Bar[];
  style: ChartStyle;
  plots: Plot[];
  hlines: HLine[];
  markers: Marker[];
  fills?: Fill[];
  clouds?: Cloud[];
  regime?: Series | null;
  levels?: Level[];
  patterns?: Pattern[];
  showVolume: boolean;
  symbol: string;
  name: string;
  resolution: string;
}) {
  const uid = useId().replace(/:/g, "");
  const [boxRef, { w, h }] = useElementSize<HTMLDivElement>();
  const n = bars.length;
  const initial = useCallback(() => ({ end: n + 4, count: Math.min(n + 4, 120) }), [n]);
  const [view, setView] = useState(initial);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; end: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const plotW = Math.max(1, w - AXIS_W);
  const count = Math.max(5, Math.min(view.count, n + 4));
  const end = Math.max(count - 4, Math.min(view.end, n + Math.floor(count / 2)));
  const start = end - count;
  const barW = plotW / count;
  const from = Math.max(0, Math.floor(start));
  const to = Math.min(n, Math.ceil(end));
  const x = useCallback((i: number) => (i - start + 0.5) * barW, [start, barW]);

  // Lower panes in the order they are first named.
  const panes = useMemo<Pane[]>(() => {
    const names: string[] = [];
    for (const p of [...plots, ...hlines, ...fills]) if (p.pane !== "price" && !names.includes(p.pane)) names.push(p.pane);
    const lowerH = Math.min(PANE_H, Math.max(72, (h - TIME_H) * 0.22));
    const priceH = Math.max(140, h - TIME_H - names.length * lowerH);
    const price: [number, number] = [Infinity, -Infinity];
    for (let i = from; i < to; i++) extend([bars[i].low, bars[i].high], price);
    const pp = plots.filter((p) => p.pane === "price");
    const pf = fills.filter((f) => f.pane === "price");
    for (const p of pp) extend(p.values.slice(from, to), price);
    for (const f of pf) extend([...f.upper.slice(from, to), ...f.lower.slice(from, to)], price);
    if (!Number.isFinite(price[0])) price.splice(0, 2, 0, 1);
    const span = price[1] - price[0] || Math.abs(price[1]) * 0.02 || 1;
    const volRoom = showVolume ? 0.22 : 0;
    const out: Pane[] = [{ name: "price", top: 0, height: priceH, lo: price[0] - span * (0.07 + volRoom), hi: price[1] + span * 0.08, plots: pp, hlines: hlines.filter((l) => l.pane === "price"), fills: pf }];
    names.forEach((nm, k) => {
      const ps = plots.filter((p) => p.pane === nm);
      const ls = hlines.filter((l) => l.pane === nm);
      const fs = fills.filter((f) => f.pane === nm);
      const r: [number, number] = [Infinity, -Infinity];
      for (const p of ps) extend(p.values.slice(from, to), r);
      extend(
        ls.map((l) => l.value),
        r,
      );
      if (ps.some((p) => p.style === "histogram")) extend([0], r);
      if (!Number.isFinite(r[0])) r.splice(0, 2, 0, 1);
      const sp = r[1] - r[0] || 1;
      out.push({ name: nm, top: priceH + k * lowerH, height: lowerH, lo: r[0] - sp * 0.1, hi: r[1] + sp * 0.1, plots: ps, hlines: ls, fills: fs });
    });
    return out;
  }, [plots, hlines, fills, bars, from, to, h, showVolume]);

  const yOf = (p: Pane) => (v: number) => p.top + PAD + ((p.hi - v) / (p.hi - p.lo || 1)) * (p.height - 2 * PAD);
  const price = panes[0];
  const py = yOf(price);
  const chartH = panes.length ? panes[panes.length - 1].top + panes[panes.length - 1].height : 0;

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = Math.min(plotW, Math.max(0, e.clientX - rect.left));
      setView((v) => {
        const c = Math.max(5, Math.min(v.count, n + 4));
        const nc = Math.max(12, Math.min(n + 4, Math.round(c * (e.deltaY > 0 ? 1.12 : 0.89))));
        const anchor = v.end - c + (mx / plotW) * c;
        const ns = anchor - (mx / plotW) * nc;
        return { count: nc, end: ns + nc };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [plotW, n]);

  const hoverIdx = hover ? Math.min(n - 1, Math.max(0, Math.floor(start + hover.x / barW))) : n - 1;
  const hb = bars[hoverIdx];
  const hoverPane = hover ? panes.find((p) => hover.y >= p.top && hover.y < p.top + p.height) : undefined;

  const timeTicks = useMemo(() => {
    const out: number[] = [];
    const step = Math.max(1, Math.ceil(96 / Math.max(1, barW)));
    for (let i = Math.ceil(from / step) * step; i < to; i += step) out.push(i);
    return out;
  }, [from, to, barW]);
  const intraday = resolution !== "1d";
  const dayStarts = useMemo(() => {
    if (!intraday) return [];
    const out: number[] = [];
    for (let i = Math.max(1, from); i < to; i++) if (new Date(bars[i].t).getUTCDate() !== new Date(bars[i - 1].t).getUTCDate()) out.push(i);
    return out;
  }, [bars, from, to, intraday]);
  const label = (t: number) => {
    const d = new Date(t);
    return intraday && (d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0) ? TIME_SHORT.format(d) : DATE_SHORT.format(d);
  };

  const zoom = (f: number) => setView((v) => ({ count: Math.max(12, Math.min(n + 4, Math.round(v.count * f))), end: v.end }));
  const lastBar = bars[n - 1];
  const up = (b: Bar) => b.close >= b.open;
  const maxVol = useMemo(() => Math.max(1e-12, ...bars.slice(from, to).map((b) => b.volume)), [bars, from, to]);
  const bodyW = Math.max(1, Math.min(16, barW * 0.7));
  const closes = useMemo(() => bars.map((b) => b.close), [bars]);
  const viewUp = n > 1 && bars[Math.min(n - 1, to - 1)].close >= bars[from].close;

  // Signal labels go on the newest marks first and skip any mark too close to one already labelled.
  const labelled = useMemo(() => {
    const idx = [...new Set(markers.flatMap((m) => m.bars.filter((i) => i >= from && i < to)))].sort((a, b) => b - a);
    const keep: number[] = [];
    for (const i of idx) {
      if (keep.length >= 6) break;
      if (keep.every((k) => Math.abs(k - i) * barW >= 96)) keep.push(i);
    }
    return new Set(keep);
  }, [markers, from, to, barW]);

  if (!n) return <div className="grid h-full place-items-center text-sm text-muted">No candles for this subnet yet.</div>;

  const valueAt = (s: Series) => s[hoverIdx];
  const chg = hb && hb.open ? ((hb.close - hb.open) / hb.open) * 100 : 0;
  const barPatterns = patterns.filter((p) => p.bar === hoverIdx);
  const barSignals = markers.filter((m) => m.bars.includes(hoverIdx));
  const upC = "var(--ok)";
  const downC = "var(--bad)";

  return (
    <div ref={boxRef} className="relative h-full min-h-[340px] w-full select-none overflow-hidden">
      {w > 0 && h > 0 && (
        <svg
          ref={svgRef}
          width={w}
          height={h}
          className="block touch-none"
          role="img"
          aria-label={`${symbol} price chart with ${plots.length} indicator lines`}
          style={{ cursor: dragging ? "grabbing" : "crosshair" }}
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, end: view.end };
            setDragging(true);
          }}
          onPointerUp={() => {
            drag.current = null;
            setDragging(false);
          }}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            if (drag.current) {
              const d = drag.current;
              setView((v) => ({ ...v, end: d.end - (e.clientX - d.x) / barW }));
            }
            setHover(mx <= plotW && my <= chartH ? { x: mx, y: my } : null);
          }}
          onDoubleClick={() => setView(initial())}
        >
          <defs>
            <linearGradient id={`${uid}-area`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={viewUp ? upC : downC} stopOpacity={0.32} />
              <stop offset="100%" stopColor={viewUp ? upC : downC} stopOpacity={0} />
            </linearGradient>
            <linearGradient id={`${uid}-vu`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={upC} stopOpacity={0.45} />
              <stop offset="100%" stopColor={upC} stopOpacity={0.08} />
            </linearGradient>
            <linearGradient id={`${uid}-vd`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={downC} stopOpacity={0.45} />
              <stop offset="100%" stopColor={downC} stopOpacity={0.08} />
            </linearGradient>
          </defs>

          {/* Grid and price axes */}
          {panes.map((p) => {
            const y = yOf(p);
            const ticks = niceTicks(p.lo, p.hi, Math.max(2, Math.round(p.height / 56)));
            return (
              <g key={p.name}>
                {p.top > 0 && <rect x={0} y={p.top} width={w} height={1} fill="var(--edge)" />}
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeOpacity={0.7} />
                    <text x={plotW + 8} y={y(t) + 3.5} fontSize={10} className="fill-muted font-code">
                      {formatAxisPrice(t)}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          {timeTicks.map((i) => (
            <g key={i}>
              <line x1={x(i)} x2={x(i)} y1={0} y2={chartH} stroke="var(--line)" strokeOpacity={0.55} />
              <text x={x(i)} y={chartH + 17} fontSize={10} textAnchor="middle" className="fill-muted font-code">
                {label(bars[i].t)}
              </text>
            </g>
          ))}
          <rect x={plotW} y={0} width={1} height={chartH} fill="var(--line)" />
          <rect x={0} y={chartH} width={w} height={1} fill="var(--line)" />

          <svg x={0} y={0} width={plotW} height={chartH} overflow="hidden">
            {/* Watermark */}
            <text x={plotW / 2} y={price.height / 2} textAnchor="middle" fontSize={Math.min(96, plotW / 7)} fontWeight={700} className="fill-fg" opacity={0.035}>
              {symbol}
            </text>
            <text x={plotW / 2} y={price.height / 2 + Math.min(34, plotW / 20)} textAnchor="middle" fontSize={Math.min(22, plotW / 30)} className="fill-fg" opacity={0.05}>
              {name} · {resolution}
            </text>

            {/* Trend background: green runs while EMA 20 is above EMA 50, red below */}
            {regime &&
              (() => {
                const rects: React.ReactNode[] = [];
                let runStart = -1;
                let runVal = 0;
                for (let i = from; i <= to; i++) {
                  const v = i < to ? (regime[i] ?? 0) : 0;
                  if (v !== runVal) {
                    if (runVal !== 0 && runStart >= 0) rects.push(<rect key={`rg${runStart}`} x={x(runStart) - barW / 2} y={0} width={(i - runStart) * barW} height={price.height} fill={runVal > 0 ? upC : downC} opacity={0.045} />);
                    runStart = i;
                    runVal = v;
                  }
                }
                return rects;
              })()}

            {/* Day separators */}
            {dayStarts.map((i) => (
              <line key={`d${i}`} x1={x(i) - barW / 2} x2={x(i) - barW / 2} y1={0} y2={chartH} stroke="var(--edge)" strokeOpacity={0.5} strokeDasharray="1 3" />
            ))}

            {/* Bands and clouds */}
            {panes.map((p) => {
              const y = yOf(p);
              return p.fills.map((f, k) => bandPaths(f.upper, f.lower, from, to, x, y).map((d, j) => <path key={`f${p.name}${k}-${j}`} d={d} fill={f.color} opacity={0.08} />));
            })}
            {clouds.map((c, k) => {
              const segs: React.ReactNode[] = [];
              for (let i = Math.max(from, 1); i < to; i++) {
                const [a0, b0, a1, b1] = [c.a[i - 1], c.b[i - 1], c.a[i], c.b[i]];
                if (!finite(a0) || !finite(b0) || !finite(a1) || !finite(b1)) continue;
                const bull = a1 >= b1;
                segs.push(<path key={`c${k}-${i}`} d={`M${x(i - 1)},${py(a0)}L${x(i)},${py(a1)}L${x(i)},${py(b1)}L${x(i - 1)},${py(b0)}Z`} fill={bull ? upC : downC} opacity={0.14} />);
              }
              return segs;
            })}

            {/* Volume */}
            {showVolume &&
              bars.slice(from, to).map((b, k) => {
                const i = from + k;
                const vh = (b.volume / maxVol) * price.height * 0.2;
                return <rect key={`v${i}`} x={x(i) - bodyW / 2} y={price.height - vh} width={bodyW} height={vh} rx={bodyW > 5 ? 1 : 0} fill={`url(#${uid}-${up(b) ? "vu" : "vd"})`} />;
              })}

            {/* Support and resistance */}
            {levels.map((l, k) => {
              const yy = py(l.price);
              if (yy < 0 || yy > price.height) return null;
              const c = l.kind === "support" ? upC : downC;
              const tag = `${l.kind === "support" ? "S" : "R"}${levels.filter((m, j) => m.kind === l.kind && j <= k).length}`;
              return (
                <g key={`lv${k}`}>
                  <line x1={0} x2={plotW} y1={yy} y2={yy} stroke={c} strokeOpacity={0.5} strokeDasharray="6 4" />
                  <title>{`${l.kind === "support" ? "Support" : "Resistance"} ${tag} at ${formatAxisPrice(l.price)}, ${l.touches} swing${l.touches === 1 ? "" : "s"}`}</title>
                </g>
              );
            })}

            {/* Price */}
            {style === "line" || style === "area" ? (
              <>
                {style === "area" && <path d={`${linePath(closes, from, to, x, py)}L${x(to - 1)},${price.height}L${x(from)},${price.height}Z`} fill={`url(#${uid}-area)`} />}
                <path d={linePath(closes, from, to, x, py)} fill="none" stroke={viewUp ? upC : downC} strokeWidth={1.8} strokeLinejoin="round" />
              </>
            ) : (
              bars.slice(from, to).map((b, k) => {
                const i = from + k;
                const isUp = up(b);
                const c = isUp ? upC : downC;
                const yo = py(b.open);
                const yc = py(b.close);
                const top = Math.min(yo, yc);
                const bh = Math.max(1, Math.abs(yc - yo));
                const hollow = style === "hollow" && isUp;
                return (
                  <g key={i}>
                    <line x1={x(i)} x2={x(i)} y1={py(b.high)} y2={hollow ? top : py(b.low)} stroke={c} strokeWidth={1} />
                    {hollow && <line x1={x(i)} x2={x(i)} y1={top + bh} y2={py(b.low)} stroke={c} strokeWidth={1} />}
                    <rect x={x(i) - bodyW / 2 + (hollow ? 0.5 : 0)} y={top + (hollow ? 0.5 : 0)} width={Math.max(1, bodyW - (hollow ? 1 : 0))} height={Math.max(1, bh - (hollow ? 1 : 0))} rx={bodyW > 6 ? 1 : 0} fill={hollow ? "var(--panel)" : c} stroke={hollow ? c : "none"} />
                  </g>
                );
              })
            )}

            {/* Indicator lines, histograms and reference lines */}
            {panes.map((p) => {
              const y = yOf(p);
              return (
                <g key={`ind-${p.name}`}>
                  {p.hlines.map((l, k) => (
                    <g key={`h${k}`}>
                      <line x1={0} x2={plotW} y1={y(l.value)} y2={y(l.value)} stroke={l.color ?? "var(--muted)"} strokeDasharray="4 4" opacity={0.6} />
                      {l.title && (
                        <text x={plotW - 6} y={y(l.value) - 4} fontSize={9} textAnchor="end" className="fill-muted font-code">
                          {l.title}
                        </text>
                      )}
                    </g>
                  ))}
                  {p.plots.map((pl, k) =>
                    pl.style === "histogram" ? (
                      <g key={`p${k}`}>
                        {pl.values.slice(from, to).map((v, j) => {
                          if (!finite(v)) return null;
                          const prev = pl.values[from + j - 1];
                          const rising = finite(prev) ? v >= prev : true;
                          const c = pl.color ?? (v >= 0 ? upC : downC);
                          return <rect key={j} x={x(from + j) - bodyW / 2} y={Math.min(y(v), y(0))} width={bodyW} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={c} opacity={rising === v >= 0 ? 0.75 : 0.35} />;
                        })}
                      </g>
                    ) : (
                      <path key={`p${k}`} d={linePath(pl.values, from, to, x, y)} fill="none" stroke={pl.color ?? PALETTE[k % PALETTE.length]} strokeWidth={1.5} strokeLinejoin="round" />
                    ),
                  )}
                </g>
              );
            })}

            {/* Candle patterns */}
            {patterns
              .filter((p) => p.bar >= from && p.bar < to)
              .slice(-8)
              .map((p) => {
                const b = bars[p.bar];
                const cx = x(p.bar);
                const cy = p.dir === "up" ? py(b.low) + 30 : py(b.high) - 30;
                const c = p.dir === "up" ? upC : downC;
                const wd = p.short.length * 6 + 8;
                return (
                  <g key={`pt${p.bar}`}>
                    <line x1={cx} x2={cx} y1={p.dir === "up" ? py(b.low) + 3 : py(b.high) - 3} y2={p.dir === "up" ? cy - 7 : cy + 7} stroke={c} strokeOpacity={0.5} />
                    <rect x={cx - wd / 2} y={cy - 7} width={wd} height={14} rx={7} fill="var(--panel)" stroke={c} />
                    <text x={cx} y={cy + 3} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={c} className="font-code">
                      {p.short}
                    </text>
                    <title>{`${p.name} · ${TIME_FULL.format(new Date(b.t))} UTC`}</title>
                  </g>
                );
              })}

            {/* Signal marks */}
            {markers.map((m, k) =>
              m.bars
                .filter((i) => i >= from && i < to)
                .map((i) => {
                  const b = bars[i];
                  const cx = x(i);
                  const isUp = m.dir === "up";
                  const s = Math.max(4, Math.min(6, barW * 0.45));
                  const yy = isUp ? py(b.low) + 8 : py(b.high) - 8;
                  const c = isUp ? upC : downC;
                  const tri = isUp ? `M${cx},${yy} l${s},${s * 1.6} h${-2 * s}Z` : `M${cx},${yy} l${s},${-s * 1.6} h${-2 * s}Z`;
                  const text = m.title.length > 16 ? `${m.title.slice(0, 15)}…` : m.title;
                  const tw = text.length * 5.6 + 14;
                  const ly = isUp ? yy + s * 1.6 + 4 : yy - s * 1.6 - 20;
                  return (
                    <g key={`${k}-${i}`}>
                      <path d={tri} fill={c} />
                      {labelled.has(i) && (
                        <>
                          <rect x={cx - tw / 2} y={ly} width={tw} height={16} rx={4} fill={c} />
                          <text x={cx} y={ly + 11} fontSize={9.5} fontWeight={600} textAnchor="middle" className="fill-bg">
                            {text}
                          </text>
                        </>
                      )}
                      <title>{`${m.title} · ${TIME_FULL.format(new Date(b.t))} UTC`}</title>
                    </g>
                  );
                }),
            )}

            {/* Crosshair */}
            {hover && (
              <g pointerEvents="none">
                <rect x={x(hoverIdx) - barW / 2} y={0} width={barW} height={chartH} fill="var(--fg)" opacity={0.04} />
                <line x1={x(hoverIdx)} x2={x(hoverIdx)} y1={0} y2={chartH} stroke="var(--muted)" strokeDasharray="3 3" />
                <line x1={0} x2={plotW} y1={hover.y} y2={hover.y} stroke="var(--muted)" strokeDasharray="3 3" />
              </g>
            )}
          </svg>

          {/* Level tags on the axis */}
          {levels.map((l, k) => {
            const yy = py(l.price);
            if (yy < 0 || yy > price.height) return null;
            // Skip a tag that would sit under the last price tag.
            if (lastBar && Math.abs(yy - py(lastBar.close)) < 16) return null;
            const c = l.kind === "support" ? upC : downC;
            const tag = `${l.kind === "support" ? "S" : "R"}${levels.filter((m, j) => m.kind === l.kind && j <= k).length}`;
            return (
              <g key={`lt${k}`}>
                <rect x={plotW + 2} y={yy - 8} width={AXIS_W - 4} height={16} rx={3} fill="var(--panel)" stroke={c} />
                <text x={plotW + 6} y={yy + 3.5} fontSize={9} className="font-code" fill={c}>
                  <tspan fontWeight={700}>{tag}</tspan> {formatAxisPrice(l.price)}
                </text>
              </g>
            );
          })}

          {/* Last price tag */}
          {lastBar && lastBar.close >= price.lo && lastBar.close <= price.hi && (
            <g>
              <line x1={0} x2={plotW} y1={py(lastBar.close)} y2={py(lastBar.close)} stroke={up(lastBar) ? upC : downC} strokeDasharray="1 3" />
              <rect x={plotW + 2} y={py(lastBar.close) - 10} width={AXIS_W - 4} height={20} rx={3} fill={up(lastBar) ? upC : downC} />
              <text x={plotW + 8} y={py(lastBar.close) + 4} fontSize={10.5} className="fill-bg font-code font-semibold">
                {formatAxisPrice(lastBar.close)}
              </text>
            </g>
          )}

          {/* Axis labels under the crosshair */}
          {hover && hb && (
            <g pointerEvents="none">
              {hoverPane && (
                <>
                  <rect x={plotW + 2} y={hover.y - 10} width={AXIS_W - 4} height={20} rx={3} fill="var(--fg)" />
                  <text x={plotW + 8} y={hover.y + 4} fontSize={10} className="fill-bg font-code">
                    {formatAxisPrice(hoverPane.hi - ((hover.y - hoverPane.top - PAD) / (hoverPane.height - 2 * PAD)) * (hoverPane.hi - hoverPane.lo))}
                  </text>
                </>
              )}
              <rect x={Math.min(plotW - 118, Math.max(0, x(hoverIdx) - 59))} y={chartH + 4} width={118} height={19} rx={3} fill="var(--fg)" />
              <text x={Math.min(plotW - 59, Math.max(59, x(hoverIdx)))} y={chartH + 17} fontSize={10} textAnchor="middle" className="fill-bg font-code">
                {TIME_FULL.format(new Date(hb.t))}
              </text>
            </g>
          )}
        </svg>
      )}

      {/* Legends */}
      {hb &&
        panes.map((p) => (
          <div key={`lg-${p.name}`} className="pointer-events-none absolute left-2 flex max-w-[calc(100%-96px)] flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]" style={{ top: p.top + 6 }}>
            {p.name === "price" ? (
              <>
                <span className="rounded-md bg-surface/80 px-1.5 py-0.5 text-xs font-semibold text-fg backdrop-blur">
                  {symbol} · {resolution}
                </span>
                <span className="font-code text-muted">
                  O <span className={up(hb) ? "text-ok" : "text-bad"}>{formatPrice(hb.open)}</span> H <span className={up(hb) ? "text-ok" : "text-bad"}>{formatPrice(hb.high)}</span> L <span className={up(hb) ? "text-ok" : "text-bad"}>{formatPrice(hb.low)}</span> C{" "}
                  <span className={up(hb) ? "text-ok" : "text-bad"}>{formatPrice(hb.close)}</span>
                </span>
                <span className={`font-code ${up(hb) ? "text-ok" : "text-bad"}`}>
                  {chg >= 0 ? "+" : ""}
                  {chg.toFixed(2)}%
                </span>
              </>
            ) : (
              <span className="rounded-md bg-surface/80 px-1.5 py-0.5 font-semibold text-fg backdrop-blur">{p.name}</span>
            )}
            {p.plots.map((pl, k) => (
              <span key={k} className="inline-flex items-center gap-1 whitespace-nowrap font-code" style={{ color: pl.color ?? PALETTE[k % PALETTE.length] }}>
                <span className="size-1.5 rounded-full" style={{ background: pl.color ?? PALETTE[k % PALETTE.length] }} />
                {pl.title} {finite(valueAt(pl.values)) ? formatPrice(valueAt(pl.values) as number) : "—"}
              </span>
            ))}
          </div>
        ))}

      {/* Floating bar card */}
      {hover && hb && hover.y < price.height && (
        <div
          className="pointer-events-none absolute z-10 w-48 rounded-xl border border-line bg-panel/95 p-2.5 text-[11px] shadow-xl backdrop-blur"
          style={{ left: hover.x + 18 + 192 > plotW ? hover.x - 18 - 192 : hover.x + 18, top: Math.min(price.height - 150, Math.max(8, hover.y - 40)) }}
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-code text-muted">{TIME_FULL.format(new Date(hb.t))}</span>
            <span className={`rounded px-1 font-code font-semibold ${up(hb) ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
              {chg >= 0 ? "▲" : "▼"} {Math.abs(chg).toFixed(2)}%
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-code">
            {(["open", "high", "low", "close"] as const).map((k) => (
              <div key={k} className="flex justify-between">
                <dt className="text-muted capitalize">{k}</dt>
                <dd>{formatPrice(hb[k])}</dd>
              </div>
            ))}
            <div className="col-span-2 flex justify-between">
              <dt className="text-muted">Volume</dt>
              <dd>{formatPrice(hb.volume, true)} τ</dd>
            </div>
          </dl>
          {(barPatterns.length > 0 || barSignals.length > 0) && (
            <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
              {barPatterns.map((p) => (
                <div key={p.name} className={p.dir === "up" ? "text-ok" : "text-bad"}>
                  {p.dir === "up" ? "▲" : "▼"} {p.name}
                </div>
              ))}
              {barSignals.map((m) => (
                <div key={m.title} className={m.dir === "up" ? "text-ok" : "text-bad"}>
                  {m.dir === "up" ? "▲" : "▼"} {m.title}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Zoom controls */}
      <div className="absolute flex items-center gap-0.5 rounded-lg border border-line bg-panel/90 p-0.5 shadow-sm backdrop-blur" style={{ right: AXIS_W + 8, top: Math.max(0, price.height - 40) }}>
        {(
          [
            ["minus", "Zoom out", () => zoom(1.25)],
            ["plus", "Zoom in", () => zoom(0.8)],
            ["fit", "Reset view", () => setView(initial())],
          ] as const
        ).map(([icon, title, on]) => (
          <button key={icon} type="button" onClick={on} title={title} aria-label={title} className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-fg">
            <Icon name={icon} className="size-3.5" />
          </button>
        ))}
      </div>
    </div>
  );
}
