"use client";

import { useState } from "react";
import { MarketChart, type Candle as ChartCandle, type MarketRange } from "@/components/ui/market-chart";
import type { Candle } from "@/lib/market/taoswap";
import { cn } from "@/lib/utils";

const RES = ["15m", "1h", "4h", "1d"] as const;
type Res = (typeof RES)[number];

// Ranges per candle size; the feed returns up to 168 candles.
const RANGES: Record<Res, MarketRange[]> = {
  "15m": [
    { label: "6H", bars: 24 },
    { label: "24H", bars: 96 },
    { label: "All", bars: null },
  ],
  "1h": [
    { label: "24H", bars: 24 },
    { label: "3D", bars: 72 },
    { label: "7D", bars: null },
  ],
  "4h": [
    { label: "3D", bars: 18 },
    { label: "7D", bars: 42 },
    { label: "All", bars: null },
  ],
  "1d": [
    { label: "1M", bars: 30 },
    { label: "3M", bars: 90 },
    { label: "All", bars: null },
  ],
};

const toChart = (c: Candle[]): ChartCandle[] => c.map((d) => ({ t: d.time * 1000, open: d.open, high: d.high, low: d.low, close: d.close, volume: d.volume }));

type Pick = { netuid: number; name: string };

/**
 * Price chart of a subnet token: candles or area, volume, ranges, and candle sizes read from
 * /api/v1/market/{netuid}/candles. The first set comes from the server render.
 */
export function SubnetPriceChart({ netuid, name, initial, initialRes = "1h", height = 420, theme = "app", live = false, subnets, className }: { netuid: number; name: string; initial: Candle[]; initialRes?: Res; height?: number; theme?: "app" | "light"; live?: boolean; subnets?: Pick[]; className?: string }) {
  const [sel, setSel] = useState<Pick>({ netuid, name });
  const [res, setRes] = useState<Res>(initialRes);
  const [data, setData] = useState<ChartCandle[]>(() => toChart(initial));
  const [variant, setVariant] = useState<"candles" | "area">("candles");
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");

  async function load(p: Pick, r: Res) {
    setStatus("loading");
    try {
      const out = await fetch(`/api/v1/market/${p.netuid}/candles?resolution=${r}`).then((x) => x.json());
      if (!Array.isArray(out.data)) throw new Error(out.error ?? "No candles");
      setData(toChart(out.data));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  const chip = theme === "light" ? "bg-[#f3f3f3]" : "bg-surface";
  const on = theme === "light" ? "bg-white text-[#111] shadow-sm" : "bg-panel text-fg shadow-sm";
  const off = theme === "light" ? "text-[#8a8a8a] hover:text-[#111]" : "text-muted hover:text-fg";
  const seg = <T extends string>(items: readonly T[], value: T, onPick: (v: T) => void, label: string) => (
    <div role="tablist" aria-label={label} className={cn("flex rounded-lg p-0.5", chip)}>
      {items.map((v) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} onClick={() => onPick(v)} className={cn("rounded-md px-2.5 py-1 font-mono text-[11px] capitalize", v === value ? cn("font-semibold", on) : off)}>
          {v}
        </button>
      ))}
    </div>
  );

  return (
    <div className={className}>
      {subnets && subnets.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {subnets.map((s) => (
            <button
              key={s.netuid}
              type="button"
              onClick={() => {
                if (s.netuid === sel.netuid) return;
                setSel(s);
                void load(s, res);
              }}
              className={cn("rounded-full border px-3 py-1 text-xs transition", s.netuid === sel.netuid ? (theme === "light" ? "border-[#111] bg-[#111] text-white" : "border-fg bg-fg text-panel") : theme === "light" ? "border-black/10 text-[#555] hover:border-black/40" : "border-line text-muted hover:text-fg")}
            >
              {s.name} <span className="font-mono opacity-60">SN{s.netuid}</span>
            </button>
          ))}
        </div>
      )}
      <MarketChart
        key={`${sel.netuid}-${res}`}
        data={data}
        symbol={`SN${sel.netuid}`}
        name={sel.name}
        variant={variant}
        showVolume={variant === "candles"}
        ranges={RANGES[res]}
        defaultRange={RANGES[res][RANGES[res].length - 1].label}
        height={height}
        theme={theme}
        live={live}
        status={status === "ready" ? undefined : status}
        onRetry={() => void load(sel, res)}
        toolbar={
          <>
            {seg(["candles", "area"] as const, variant, setVariant, "Chart type")}
            {seg(RES, res, (r) => {
              if (r === res) return;
              setRes(r);
              void load(sel, r);
            }, "Candle size")}
          </>
        }
      />
    </div>
  );
}
