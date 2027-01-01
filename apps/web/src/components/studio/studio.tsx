"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Delta, SubnetMark, tao } from "@/components/market/bits";
import { Icon } from "@/components/icons";
import { TIME_FULL, formatPrice } from "@/components/ui/market-chart-utils/chart-engine";
import * as ta from "@/lib/studio/indicators";
import { EXAMPLES, FUNCTIONS, run, ScriptError, VARIABLES, type Bars, type Facts, type HLine, type Plot, type ScriptResult } from "@/lib/studio/script";
import type { Candle } from "@/lib/market/taoswap";
import { cn } from "@/lib/utils";
import { heikinAshi, labelOf, levels, patterns, regime, technicalRating, trendBadges, type Badge } from "@/lib/studio/analysis";
import { RatingCard } from "./rating-gauge";
import { StudioChart, type Bar, type ChartStyle, type Cloud, type Fill } from "./studio-chart";

const RES = ["15m", "1h", "4h", "1d"] as const;
type Res = (typeof RES)[number];

export type StudioRow = { netuid: number; name: string; price: number; change24h: number | null; structural: number; signal: number };
export type FactInfo = { key: string; label: string; value: number | null; unit?: string; hint: string };

const toBars = (c: Candle[]): Bar[] => c.map((d) => ({ t: d.time * 1000, open: d.open, high: d.high, low: d.low, close: d.close, volume: d.volume }));

const INDICATORS = [
  { id: "volume", label: "Volume", group: "Overlays" },
  { id: "ema", label: "EMA 9 / 21", group: "Overlays" },
  { id: "cloud", label: "Trend cloud (EMA 9 / 21)", group: "Overlays" },
  { id: "sma50", label: "SMA 50", group: "Overlays" },
  { id: "bb", label: "Bollinger 20, 2", group: "Overlays" },
  { id: "vwap", label: "VWAP", group: "Overlays" },
  { id: "rsi", label: "RSI 14", group: "Panes" },
  { id: "macd", label: "MACD 12, 26, 9", group: "Panes" },
  { id: "trendbg", label: "Trend background", group: "Chart reading" },
  { id: "patterns", label: "Candle patterns", group: "Chart reading" },
  { id: "levels", label: "Support / resistance", group: "Chart reading" },
] as const;
type IndicatorId = (typeof INDICATORS)[number]["id"];

/** Built-in indicators from the toolbar, as the same plot objects a script produces. */
function builtIn(on: Set<IndicatorId>, b: Bars): { plots: Plot[]; hlines: HLine[]; fills: Fill[]; clouds: Cloud[] } {
  const plots: Plot[] = [];
  const hlines: HLine[] = [];
  const fills: Fill[] = [];
  const clouds: Cloud[] = [];
  const line = (values: ta.Series, title: string, color: string, pane = "price") => plots.push({ values, title, color, pane, style: "line" });
  const e9 = ta.ema(b.close, 9);
  const e21 = ta.ema(b.close, 21);
  if (on.has("cloud")) clouds.push({ a: e9, b: e21 });
  if (on.has("ema")) {
    line(e9, "EMA 9", "#4c8dff");
    line(e21, "EMA 21", "#f5b947");
  }
  if (on.has("sma50")) line(ta.sma(b.close, 50), "SMA 50", "#f472b6");
  if (on.has("bb")) {
    const bb = ta.bollinger(b.close, 20, 2);
    fills.push({ upper: bb.upper, lower: bb.lower, color: "#2dd4bf", pane: "price" });
    line(bb.upper, "BB up", "#2dd4bf");
    line(bb.mid, "BB mid", "#94a3b8");
    line(bb.lower, "BB low", "#2dd4bf");
  }
  if (on.has("vwap")) line(ta.vwap(b.high, b.low, b.close, b.volume), "VWAP", "#fb923c");
  if (on.has("rsi")) {
    line(ta.rsi(b.close, 14), "RSI 14", "#a78bfa", "RSI");
    hlines.push({ value: 70, title: "70", pane: "RSI", color: null }, { value: 30, title: "30", pane: "RSI", color: null });
  }
  if (on.has("macd")) {
    const m = ta.macd(b.close, 12, 26, 9);
    plots.push({ values: m.hist, title: "Hist", color: null, pane: "MACD", style: "histogram" });
    line(m.macd, "MACD", "#38bdf8", "MACD");
    line(m.signal, "Signal", "#fb923c", "MACD");
    hlines.push({ value: 0, title: "", pane: "MACD", color: null });
  }
  return { plots, hlines, fills, clouds };
}

const BADGE_TONE = { ok: "border-ok/30 bg-ok-soft text-ok", bad: "border-bad/30 bg-bad-soft text-bad", warn: "border-warn/30 bg-warn-soft text-warn", neutral: "border-line bg-surface text-muted" } as const;
const ARROW = { up: "▲", down: "▼", flat: "◆" } as const;

function BadgeChip({ b }: { b: Badge }) {
  return (
    <span title={b.hint} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]", BADGE_TONE[b.tone])}>
      <span className="text-[9px]">{ARROW[b.dir]}</span>
      <span className="opacity-75">{b.label}</span>
      <span className="font-semibold">{b.value}</span>
    </span>
  );
}

type Tab = "script" | "signals" | "reference";

// Opens with the example that reads the subnet's own scores, since the toolbar already draws EMA 9 / 21.
const DEFAULT_SCRIPT = (EXAMPLES.find((e) => e.name === "Subnet risk gate") ?? EXAMPLES[0]).code;

/**
 * The Studio workspace: a subnet token chart with toolbar indicators and vibit script, the list of subnets,
 * and the subnet's own risk facts, which scripts read as `subnet.<key>`. Nothing here places an order.
 */
export function Studio({ netuid, name, res: res0, candles, list, facts, factInfo }: { netuid: number; name: string; res: Res; candles: Candle[]; list: StudioRow[]; facts: Facts; factInfo: FactInfo[] }) {
  const router = useRouter();
  const [res, setRes] = useState<Res>(res0);
  const [loaded, setLoaded] = useState<{ key: string; bars: Bar[] } | null>(null);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const [style, setStyle] = useState<ChartStyle>("candles");
  const [on, setOn] = useState<Set<IndicatorId>>(() => new Set<IndicatorId>(["volume", "ema", "cloud", "trendbg", "patterns", "levels"]));
  const [menu, setMenu] = useState(false);
  const [code, setCode] = useState(DEFAULT_SCRIPT);
  const [applied, setApplied] = useState(DEFAULT_SCRIPT);
  const [scriptOn, setScriptOn] = useState(true);
  const [tab, setTab] = useState<Tab>("script");
  const [panel, setPanel] = useState(true);
  const [q, setQ] = useState("");
  const gutter = useRef<HTMLDivElement | null>(null);

  const key = `${netuid}-${res}`;
  const propBars = useMemo(() => toBars(candles), [candles]);
  const bars = key === `${netuid}-${res0}` ? propBars : loaded?.key === key ? loaded.bars : propBars;
  const series = useMemo<Bars>(() => ({ time: bars.map((b) => b.t), open: bars.map((b) => b.open), high: bars.map((b) => b.high), low: bars.map((b) => b.low), close: bars.map((b) => b.close), volume: bars.map((b) => b.volume) }), [bars]);

  const result = useMemo<{ ok: ScriptResult | null; error: ScriptError | Error | null }>(() => {
    if (!scriptOn || !applied.trim()) return { ok: null, error: null };
    try {
      return { ok: run(applied, series, facts), error: null };
    } catch (e) {
      return { ok: null, error: e instanceof Error ? e : new Error(String(e)) };
    }
  }, [applied, series, facts, scriptOn]);
  const base = useMemo(() => builtIn(on, series), [on, series]);
  const rating = useMemo(() => technicalRating(series), [series]);
  const badges = useMemo(() => trendBadges(series), [series]);
  const pats = useMemo(() => patterns(series), [series]);
  const lvls = useMemo(() => levels(series), [series]);
  const reg = useMemo(() => regime(series.close), [series]);
  const shownBars = useMemo(() => {
    if (style !== "heikin") return bars;
    const ha = heikinAshi(series);
    return bars.map((b, i) => ({ ...b, open: ha.open[i], high: ha.high[i], low: ha.low[i], close: ha.close[i] }));
  }, [bars, series, style]);
  const lastPattern = pats[pats.length - 1];
  const plots = [...base.plots, ...(result.ok?.plots ?? [])];
  const hlines = [...base.hlines, ...(result.ok?.hlines ?? [])];
  const markers = useMemo(() => result.ok?.markers ?? [], [result]);
  const errLine = result.error instanceof ScriptError ? result.error.line : 0;

  async function pickRes(r: Res) {
    if (r === res) return;
    setRes(r);
    window.history.replaceState(null, "", `/studio?netuid=${netuid}&res=${r}`);
    if (r === res0) return;
    setStatus("loading");
    try {
      const out = await fetch(`/api/v1/market/${netuid}/candles?resolution=${r}`).then((x) => x.json());
      if (!Array.isArray(out.data)) throw new Error(out.error ?? "No candles");
      setLoaded({ key: `${netuid}-${r}`, bars: toBars(out.data) });
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  const toggle = (id: IndicatorId) =>
    setOn((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const signals = useMemo(
    () =>
      [...markers.flatMap((m) => m.bars.map((i) => ({ i, title: m.title, dir: m.dir, kind: "script" as const }))), ...(on.has("patterns") ? pats.map((p) => ({ i: p.bar, title: p.name, dir: p.dir, kind: "pattern" as const })) : [])]
        .sort((a, b) => b.i - a.i)
        .slice(0, 200),
    [markers, pats, on],
  );
  const lines = code.split("\n").length;
  const shown = list.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()) || String(r.netuid) === q.replace(/^sn/i, ""));
  const last = bars[bars.length - 1];
  const first = bars[0];

  const seg = "flex rounded-lg bg-surface p-0.5";
  const segBtn = (active: boolean) => cn("rounded-md px-2.5 py-1 font-mono text-[11px]", active ? "bg-panel font-semibold text-fg shadow-sm" : "text-muted hover:text-fg");

  return (
    <div className="grid min-h-[760px] flex-1 grid-cols-1 xl:min-h-0 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-h-0 min-w-0 flex-col">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2 2xl:flex-nowrap">
          <div className="flex items-center gap-2 pr-2">
            <SubnetMark netuid={netuid} name={name} size="size-9" rounded="rounded-lg" />
            <div className="leading-tight">
              <div className="text-sm font-semibold">
                {name} <span className="font-mono text-xs text-muted">SN{netuid}</span>
              </div>
              {last && first && (
                <div className="flex items-baseline gap-2">
                  <span className="font-code text-base font-semibold tabular-nums">τ {tao(last.close)}</span>
                  <span title={`Change over the ${bars.length} bars on the chart`} className="inline-flex items-baseline gap-1">
                    <Delta v={((last.close - first.close) / first.close) * 100} className="text-[11px]" />
                    <span className="text-[10px] text-muted">{bars.length} bars</span>
                  </span>
                </div>
              )}
            </div>
          </div>
          <div role="tablist" aria-label="Candle size" className={seg}>
            {RES.map((r) => (
              <button key={r} type="button" role="tab" aria-selected={r === res} onClick={() => void pickRes(r)} className={segBtn(r === res)}>
                {r}
              </button>
            ))}
          </div>
          <div role="tablist" aria-label="Chart type" className={seg}>
            {(
              [
                ["candles", "Candles"],
                ["hollow", "Hollow"],
                ["heikin", "HA"],
                ["line", "Line"],
                ["area", "Area"],
              ] as const
            ).map(([s, l]) => (
              <button key={s} type="button" role="tab" aria-selected={s === style} title={s === "heikin" ? "Heikin Ashi" : undefined} onClick={() => setStyle(s)} className={segBtn(s === style)}>
                {l}
              </button>
            ))}
          </div>
          <div className="relative">
            <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium hover:bg-surface">
              <Icon name="chart" className="size-3.5" /> Indicators <span className="rounded bg-surface px-1 font-mono text-[10px] text-muted">{on.size}</span>
            </button>
            {menu && (
              <div className="absolute left-0 z-30 mt-1 w-64 rounded-xl border border-line bg-panel p-1 shadow-xl">
                {(["Overlays", "Panes", "Chart reading"] as const).map((g) => (
                  <div key={g}>
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">{g}</div>
                    {INDICATORS.filter((i) => i.group === g).map((i) => (
                      <label key={i.id} className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-surface">
                        {i.label}
                        <input type="checkbox" checked={on.has(i.id)} onChange={() => toggle(i.id)} className="accent-[var(--accent)]" />
                      </label>
                    ))}
                  </div>
                ))}
                <p className="border-t border-line px-2.5 pt-1.5 pb-1 text-[11px] text-muted">Write your own in the script panel below.</p>
              </div>
            )}
          </div>
          <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs">
            <input type="checkbox" checked={scriptOn} onChange={(e) => setScriptOn(e.target.checked)} className="accent-[var(--accent)]" />
            Script
            {result.ok && <span className="hidden font-mono text-[10px] text-muted 2xl:inline">{result.ok.plots.length} plots · {signals.length} signals</span>}
            {result.error && <span className="font-mono text-[10px] text-bad">error</span>}
          </label>
          <span className="ml-auto flex items-center gap-2">
            {status === "loading" && <span className="font-mono text-[11px] text-muted">loading…</span>}
            {status === "error" && (
              <button type="button" onClick={() => void pickRes(res)} className="font-mono text-[11px] text-bad underline">
                candles failed · retry
              </button>
            )}

          </span>
        </div>

        {/* Chart reading at the last bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-panel px-3 py-1.5">
          <span title="Technical rating from moving averages and oscillators" className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold", rating.score > 0.1 ? "bg-ok text-bg" : rating.score < -0.1 ? "bg-bad text-bg" : "bg-edge text-fg")}>
            {rating.score > 0.1 ? "▲" : rating.score < -0.1 ? "▼" : "◆"} {labelOf(rating.score)}
          </span>
          {badges.map((b) => (
            <BadgeChip key={b.key} b={b} />
          ))}
          {lastPattern && (
            <BadgeChip
              b={{ key: "pattern", label: "Pattern", value: `${lastPattern.name} · ${bars.length - 1 - lastPattern.bar === 0 ? "this bar" : `${bars.length - 1 - lastPattern.bar} bars ago`}`, tone: lastPattern.dir === "up" ? "ok" : "bad", dir: lastPattern.dir, hint: "Most recent candle pattern on this chart" }}
            />
          )}
          <Link href={`/market/${netuid}/trade`} className="ml-auto rounded-lg bg-fg px-2.5 py-1 text-xs font-semibold text-panel hover:opacity-90">
            Check a trade
          </Link>
        </div>

        {/* Chart */}
        <div className={cn("min-h-[340px] flex-1 bg-panel", status === "loading" && "opacity-60")}>
          <StudioChart
            key={`${key}-${bars.length}`}
            bars={shownBars}
            style={style}
            plots={plots}
            hlines={hlines}
            markers={markers}
            fills={base.fills}
            clouds={base.clouds}
            regime={on.has("trendbg") ? reg : null}
            levels={on.has("levels") ? lvls : []}
            patterns={on.has("patterns") ? pats : []}
            showVolume={on.has("volume")}
            symbol={`SN${netuid}`}
            name={name}
            resolution={res}
          />
        </div>

        {/* Bottom panel */}
        <div className={cn("flex shrink-0 flex-col border-t border-line bg-panel", panel ? "h-[300px]" : "h-10")}>
          <div className="flex items-center gap-1 border-b border-line px-2">
            {(
              [
                ["script", "vibit script"],
                ["signals", `Signals${signals.length ? ` (${signals.length})` : ""}`],
                ["reference", "Reference"],
              ] as const
            ).map(([t, l]) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setPanel(true);
                }}
                className={cn("-mb-px border-b-2 px-3 py-2 text-xs font-medium", tab === t && panel ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}
              >
                {l}
              </button>
            ))}
            <button type="button" onClick={() => setPanel(!panel)} className="ml-auto grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-fg" aria-label={panel ? "Collapse panel" : "Expand panel"}>
              <Icon name={panel ? "shrink" : "expand"} className="size-3.5" />
            </button>
          </div>

          {panel && tab === "script" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                <select
                  aria-label="Load an example"
                  value=""
                  onChange={(e) => {
                    const ex = EXAMPLES.find((x) => x.name === e.target.value);
                    if (!ex) return;
                    setCode(ex.code);
                    setApplied(ex.code);
                    setScriptOn(true);
                  }}
                  className="h-7 rounded-md border border-line bg-surface px-2 text-xs"
                >
                  <option value="">Examples…</option>
                  {EXAMPLES.map((x) => (
                    <option key={x.name}>{x.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setApplied(code);
                    setScriptOn(true);
                  }}
                  className="flex h-7 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Icon name="bolt" className="size-3.5" /> Run
                </button>
                <span className="font-mono text-[10px] text-muted">⌘/Ctrl + Enter</span>
                <span className={cn("ml-auto truncate font-mono text-[11px]", result.error ? "text-bad" : "text-muted")}>
                  {result.error ? result.error.message : result.ok ? `ok · ${result.ok.plots.length} plots · ${result.ok.hlines.length} lines · ${signals.length} signals${code !== applied ? " · edited, not run" : ""}` : "script off"}
                </span>
              </div>
              <div className="flex min-h-0 flex-1 overflow-hidden border-t border-line font-code text-xs leading-5">
                <div ref={gutter} aria-hidden className="overflow-hidden bg-surface-2 py-2 text-right text-muted select-none">
                  {Array.from({ length: lines }, (_, i) => (
                    <div key={i} className={cn("px-2", errLine === i + 1 && "bg-bad-soft text-bad")}>
                      {i + 1}
                    </div>
                  ))}
                </div>
                <textarea
                  value={code}
                  spellCheck={false}
                  aria-label="vibit script"
                  onChange={(e) => setCode(e.target.value)}
                  onScroll={(e) => {
                    if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      setApplied(code);
                      setScriptOn(true);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const s = el.selectionStart;
                      const next = `${code.slice(0, s)}  ${code.slice(el.selectionEnd)}`;
                      setCode(next);
                      requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                    }
                  }}
                  className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 font-code text-xs leading-5 whitespace-pre outline-none"
                />
              </div>
            </div>
          )}

          {panel && tab === "signals" && (
            <div className="min-h-0 flex-1 overflow-auto">
              {signals.length ? (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-panel text-left text-[11px] text-muted">
                    <tr>
                      <th className="px-3 py-1.5 font-medium">Time (UTC)</th>
                      <th className="px-3 py-1.5 font-medium">Signal</th>
                      <th className="px-3 py-1.5 font-medium">Source</th>
                      <th className="px-3 py-1.5 font-medium">Side</th>
                      <th className="px-3 py-1.5 text-right font-medium">Close</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signals.map((s, k) => (
                      <tr key={k} className="border-t border-line">
                        <td className="px-3 py-1.5 font-mono">{TIME_FULL.format(new Date(bars[s.i].t))}</td>
                        <td className="px-3 py-1.5">{s.title}</td>
                        <td className="px-3 py-1.5 text-muted">{s.kind === "script" ? "vibit script" : "candle pattern"}</td>
                        <td className={cn("px-3 py-1.5 font-mono", s.dir === "up" ? "text-ok" : "text-bad")}>{s.dir === "up" ? "▲ up" : "▼ down"}</td>
                        <td className="px-3 py-1.5 text-right font-mono">τ {formatPrice(bars[s.i].close)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="p-4 text-xs text-muted">No signals. Add a line such as signal(crossover(ema(close, 9), ema(close, 21)), &quot;Cross up&quot;, &quot;up&quot;) to the script.</p>
              )}
              <p className="border-t border-line px-3 py-2 text-[11px] text-muted">Signals mark bars on this chart. They are not orders and not advice.</p>
            </div>
          )}

          {panel && tab === "reference" && (
            <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-3 text-xs md:grid-cols-[1.4fr_1fr]">
              <div>
                <h3 className="mb-1.5 text-[11px] font-semibold text-muted uppercase">Functions</h3>
                <ul className="space-y-1">
                  {FUNCTIONS.map((f) => (
                    <li key={f.name}>
                      <code className="font-code text-fg">{f.sig}</code> <span className="text-muted">· {f.doc}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="mb-1.5 text-[11px] font-semibold text-muted uppercase">Series</h3>
                  <p className="font-mono">{VARIABLES.join(" · ")}</p>
                  <p className="mt-1 text-muted">
                    <code className="font-mono">close[1]</code> is the previous bar. Operators: + − * / % &lt; &gt; &lt;= &gt;= == != and or not, and cond ? a : b.
                  </p>
                </div>
                <div>
                  <h3 className="mb-1.5 text-[11px] font-semibold text-muted uppercase">Subnet facts</h3>
                  <ul className="space-y-1">
                    {factInfo.map((f) => (
                      <li key={f.key}>
                        <code className="font-code text-fg">subnet.{f.key}</code> <span className="text-muted">· {f.hint}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right rail */}
      <aside className="flex min-h-0 flex-col overflow-auto border-t border-line bg-panel xl:border-t-0 xl:border-l">
        <RatingCard rating={rating} />
        <div className="border-b border-line p-3">
          <h2 className="text-xs font-semibold">Subnet facts</h2>
          <p className="mt-0.5 text-[11px] text-muted">Scripts read these as subnet.&lt;key&gt;.</p>
          <dl className="mt-2 space-y-1.5">
            {factInfo.map((f) => (
              <div key={f.key} className="flex items-baseline justify-between gap-2 text-xs" title={f.hint}>
                <dt className="min-w-0 truncate text-muted">
                  {f.label} <code className="font-mono text-[10px] opacity-70">{f.key}</code>
                </dt>
                <dd className="shrink-0 font-mono font-medium tabular-nums">{f.value === null ? "—" : `${f.unit === "%" ? f.value.toFixed(2) : Number.isInteger(f.value) ? f.value.toLocaleString("en-US") : formatPrice(f.value)}${f.unit ?? ""}`}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <Link href={`/market/${netuid}`} className="rounded-md border border-line px-2 py-1 hover:bg-surface">
              Subnet page
            </Link>
            <Link href={`/market/${netuid}#governance`} className="rounded-md border border-line px-2 py-1 hover:bg-surface">
              Governance
            </Link>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="p-3 pb-2">
            <label className="flex h-8 items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 focus-within:border-accent">
              <Icon name="search" className="size-3.5 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subnets" aria-label="Search subnets" className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted" />
            </label>
          </div>
          <ul className="max-h-[420px] min-h-0 flex-1 overflow-auto xl:max-h-none">
            {shown.map((r) => (
              <li key={r.netuid}>
                <button
                  type="button"
                  onClick={() => router.push(`/studio?netuid=${r.netuid}&res=${res}`, { scroll: false })}
                  className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface", r.netuid === netuid && "bg-surface")}
                >
                  <SubnetMark netuid={r.netuid} name={r.name} size="size-6" text="text-[10px]" rounded="rounded-md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{r.name}</span>
                    <span className="font-mono text-[10px] text-muted">SN{r.netuid}</span>
                  </span>
                  <span title={`Market signal ${r.signal} on −100..100`} className={cn("rounded px-1 py-px font-code text-[10px] font-semibold", r.signal > 20 ? "bg-ok-soft text-ok" : r.signal < -20 ? "bg-bad-soft text-bad" : "bg-surface text-muted")}>
                    {r.signal > 20 ? "▲ Bull" : r.signal < -20 ? "▼ Bear" : "◆ Flat"}
                  </span>
                  <span className="w-[76px] text-right">
                    <span className="block font-mono text-[11px]">τ {tao(r.price)}</span>
                    <Delta v={r.change24h} className="text-[10px]" />
                  </span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-2 text-xs text-muted">No subnet matches.</li>}
          </ul>
        </div>
      </aside>
    </div>
  );
}
