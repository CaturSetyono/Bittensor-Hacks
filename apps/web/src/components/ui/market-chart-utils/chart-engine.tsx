"use client";

// Helpers for MarketChart: scales, paths, tweens, formatting, the range selector and the empty/loading/error states.
// Colours come from CSS variables (--mc-*) so the chart follows the app theme, or a fixed light theme on the landing.
import * as React from "react";
import { cn } from "@/lib/utils";

export type Candle = { t: number; open: number; high: number; low: number; close: number; volume: number };
export type MarketRange = { label: string; bars: number | null };
export type ChartStatus = "ready" | "loading" | "empty" | "error";

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const MORPH_SAMPLES = 96;

/** Ranges for hourly candles (the default feed): one day, three days, the full week. */
export const MARKET_RANGES: MarketRange[] = [
  { label: "24H", bars: 24 },
  { label: "3D", bars: 72 },
  { label: "7D", bars: null },
];

/** Theme variables. The app theme maps to the vibit tokens (light and dark); the light theme is fixed, for the landing. */
export const marketVarsClassName =
  "[--mc-up:var(--ok)] [--mc-down:var(--bad)] [--mc-surface:var(--panel)] [--mc-fg:var(--fg)] [--mc-muted:var(--muted)] [--mc-chip:var(--surface)] [--mc-tip:var(--fg)] [--mc-tip-fg:var(--panel)]";
export const marketLightVarsClassName =
  "[--mc-up:#17804a] [--mc-down:#c0392b] [--mc-surface:#ffffff] [--mc-fg:#111111] [--mc-muted:#8a8a8a] [--mc-chip:#f3f3f3] [--mc-tip:#111111] [--mc-tip-fg:#ffffff]";

// Keyframes live in globals.css (spectrum-mc-*); kept as a component so the chart markup stays the same.
export function Keyframes() {
  return null;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Readable price at any magnitude: subnet prices are often 0.0x τ. */
export function formatPrice(v: number, compact = false): string {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (compact && a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (compact && a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  if (a >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (a >= 1) return v.toFixed(2);
  if (a === 0) return "0";
  return v.toPrecision(4);
}

export function formatMoney(v: number, compact = false, unit = "τ"): string {
  return `${unit ? `${unit}\u00a0` : ""}${formatPrice(v, compact)}`;
}

export function formatAxisPrice(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000) return formatPrice(v, true);
  if (a >= 1) return v.toFixed(2);
  if (a === 0) return "0";
  return v.toPrecision(3);
}

export const formatSignedPct = (v: number) => `${v > 0 ? "+" : ""}${Number.isFinite(v) ? v.toFixed(2) : "0.00"}%`;

export const DATE_FULL = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const DATE_SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const TIME_FULL = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
export const TIME_SHORT = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

/** Round tick values covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return [];
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Linear resample to MORPH_SAMPLES points, so two series of different length can morph into each other. */
export function resample(values: number[], samples = MORPH_SAMPLES): number[] {
  if (!values.length) return [];
  if (values.length === 1) return Array(samples).fill(values[0]);
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * (values.length - 1);
    const j = Math.floor(x);
    const f = x - j;
    out.push(values[j] + ((values[Math.min(j + 1, values.length - 1)] ?? values[j]) - values[j]) * f);
  }
  return out;
}

/** Monotone cubic path through the points (no overshoot between samples). */
export function monotonePath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (!n) return "";
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  let path = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (pts[i + 1].x - pts[i].x) / 3;
    path += `C${pts[i].x + h},${pts[i].y + m[i] * h} ${pts[i + 1].x - h},${pts[i + 1].y - m[i + 1] * h} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return path;
}

export function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(
    (cb) => {
      const q = window.matchMedia("(prefers-reduced-motion: reduce)");
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export function useElementWidth<T extends HTMLElement>(): [React.RefCallback<T>, number] {
  const [width, setWidth] = React.useState(0);
  const observer = React.useRef<ResizeObserver | null>(null);
  const ref = React.useCallback((el: T | null) => {
    observer.current?.disconnect();
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    observer.current = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.current.observe(el);
  }, []);
  return [ref, width];
}

const ease = (t: number) => 1 - (1 - t) ** 3;

/** Animates an array of numbers to a new target. Arrays of a different length jump. */
export function useTween(target: number[], { duration = 400, enabled = true }: { duration?: number; enabled?: boolean } = {}): number[] {
  const [value, setValue] = React.useState(target);
  const from = React.useRef(target);
  const key = target.join(",");
  React.useEffect(() => {
    const start = from.current;
    if (!enabled || start.length !== target.length) {
      from.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const k = ease(p);
      const next = target.map((v, i) => start[i] + (v - start[i]) * k);
      from.current = next;
      setValue(next);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, duration, enabled]);
  return enabled ? value : target;
}

export function useTweenNumber(target: number, opts: { duration?: number; enabled?: boolean } = {}): number {
  return useTween([target], opts)[0] ?? target;
}

/** A number whose digits roll when it changes. */
export function RollingNumber({ value, format, animate = true, className }: { value: number; format: (v: number) => string; animate?: boolean; className?: string }) {
  const text = format(value);
  return (
    <span className={cn("inline-flex tabular-nums leading-none", className)} aria-label={text}>
      {text.split("").map((ch, i) => (
        <span key={`${i}-${ch}`} aria-hidden className="inline-block" style={animate && /\d/.test(ch) ? { animation: "spectrum-mc-roll 260ms cubic-bezier(0.22, 1, 0.36, 1) both" } : undefined}>
          {ch}
        </span>
      ))}
    </span>
  );
}

export function RangeSelector({ ranges, value, onChange, reduce }: { ranges: MarketRange[]; value: string; onChange: (label: string) => void; reduce?: boolean }) {
  return (
    <div role="tablist" aria-label="Range" className="flex rounded-lg bg-[var(--mc-chip)] p-0.5">
      {ranges.map((r) => {
        const on = r.label === value;
        return (
          <button
            key={r.label}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(r.label)}
            className={cn("rounded-md px-2.5 py-1 font-mono text-[11px]", !reduce && "transition-colors", on ? "bg-[var(--mc-surface)] font-semibold text-[var(--mc-fg)] shadow-sm" : "text-[var(--mc-muted)] hover:text-[var(--mc-fg)]")}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChartState({ status, height, children, empty, onRetry, variant = "bars" }: { status: ChartStatus; height: number; children: React.ReactNode; empty: { title: string; description: string }; onRetry?: () => void; variant?: "bars" | "line" }) {
  if (status === "ready") return <>{children}</>;
  return (
    <div className="relative flex w-full items-center justify-center overflow-hidden rounded-lg" style={{ height }} aria-busy={status === "loading"}>
      {status === "loading" && variant === "bars" && (
        <div aria-hidden className="absolute inset-x-3 bottom-6 flex h-1/2 items-end gap-1">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className="flex-1 rounded-sm bg-[var(--mc-chip)]" style={{ height: `${30 + ((i * 37) % 60)}%`, animation: "spectrum-mc-fade 1.1s ease-in-out infinite alternate", animationDelay: `${(i % 8) * 80}ms` }} />
          ))}
        </div>
      )}
      {status !== "loading" && (
        <div className="relative text-center">
          <p className="text-sm font-medium text-[var(--mc-fg)]">{status === "error" ? "Could not load prices" : empty.title}</p>
          <p className="mt-1 max-w-xs text-xs text-[var(--mc-muted)]">{status === "error" ? "The market data request failed." : empty.description}</p>
          {status === "error" && onRetry && (
            <button type="button" onClick={onRetry} className="mt-3 rounded-md border border-[var(--mc-chip)] px-3 py-1 text-xs text-[var(--mc-fg)] hover:bg-[var(--mc-chip)]">
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
