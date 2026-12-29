"use client";

import { CandlestickSeries, ColorType, createChart, CrosshairMode, HistogramSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import type { Candle } from "@/lib/market/taoswap";

const RES = ["15m", "1h", "4h", "1d"] as const;
type Res = (typeof RES)[number];

function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return { fg: v("--muted", "#6b6b73"), line: v("--line", "#e7e7ea"), panel: v("--panel", "#ffffff"), up: v("--ok", "#0a7d3e"), down: v("--bad", "#c8102e") };
}

/** Candles plus volume, from /api/v1/market/{netuid}/candles. The first set comes from the server render. */
export function CandleChart({ netuid, initial, initialRes = "1h", height = 420, name }: { netuid: number; initial: Candle[]; initialRes?: Res; height?: number; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<{ c: ISeriesApi<"Candlestick">; v: ISeriesApi<"Histogram"> } | null>(null);
  const [res, setRes] = useState<Res>(initialRes);
  const [data, setData] = useState<Candle[]>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const t = themeColors();
    const c = createChart(el, {
      height,
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: t.fg, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11, attributionLogo: true },
      grid: { vertLines: { color: t.line }, horzLines: { color: t.line } },
      rightPriceScale: { borderColor: t.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: t.line, timeVisible: true, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
      localization: { priceFormatter: (p: number) => p.toPrecision(6) },
    });
    const cs = c.addSeries(CandlestickSeries, { upColor: t.up, downColor: t.down, borderUpColor: t.up, borderDownColor: t.down, wickUpColor: t.up, wickDownColor: t.down, priceFormat: { type: "price", precision: 6, minMove: 0.000001 } });
    const vs = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" } });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    c.subscribeCrosshairMove((p) => {
      const d = p.seriesData.get(cs) as { open: number; high: number; low: number; close: number } | undefined;
      const vol = p.seriesData.get(vs) as { value: number } | undefined;
      setHover(d && typeof p.time === "number" ? { time: p.time, open: d.open, high: d.high, low: d.low, close: d.close, volume: vol?.value ?? 0 } : null);
    });
    chart.current = c;
    series.current = { c: cs, v: vs };
    return () => {
      c.remove();
      chart.current = null;
      series.current = null;
    };
  }, [height]);

  useEffect(() => {
    const s = series.current;
    if (!s) return;
    const t = themeColors();
    s.c.setData(data.map((d) => ({ time: d.time as UTCTimestamp, open: d.open, high: d.high, low: d.low, close: d.close })));
    s.v.setData(data.map((d) => ({ time: d.time as UTCTimestamp, value: d.volume, color: d.close >= d.open ? `${t.up}55` : `${t.down}55` })));
    chart.current?.timeScale().fitContent();
  }, [data]);

  async function pick(r: Res) {
    if (r === res) return;
    setRes(r);
    setBusy(true);
    setErr(null);
    try {
      const out = await fetch(`/api/v1/market/${netuid}/candles?resolution=${r}`).then((x) => x.json());
      if (!Array.isArray(out.data)) throw new Error(out.error ?? "No candles");
      setData(out.data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const last = hover ?? data[data.length - 1];
  const chg = last ? last.close - last.open : 0;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3 py-2">
        <div role="tablist" aria-label="Candle size" className="flex rounded-lg bg-surface p-0.5">
          {RES.map((r) => (
            <button key={r} role="tab" aria-selected={r === res} onClick={() => pick(r)} className={`rounded-md px-2.5 py-1 font-mono text-[11px] ${r === res ? "bg-panel font-semibold text-fg shadow-sm" : "text-muted hover:text-fg"}`}>
              {r}
            </button>
          ))}
        </div>
        {last && (
          <div className="flex flex-wrap gap-x-3 font-mono text-[11px] text-muted tabular-nums">
            <span className="text-fg">{name}</span>
            <span>O {last.open.toPrecision(6)}</span>
            <span>H {last.high.toPrecision(6)}</span>
            <span>L {last.low.toPrecision(6)}</span>
            <span>C {last.close.toPrecision(6)}</span>
            <span className={chg >= 0 ? "text-ok" : "text-bad"}>
              {chg >= 0 ? "+" : ""}
              {((chg / last.open) * 100).toFixed(2)}%
            </span>
            <span>Vol {last.volume.toFixed(1)} τ</span>
          </div>
        )}
        {busy && <span className="ml-auto text-[11px] text-muted">Loading…</span>}
        {err && <span className="ml-auto text-[11px] text-bad">{err}</span>}
      </div>
      <div ref={box} style={{ height }} className="w-full" />
    </div>
  );
}
