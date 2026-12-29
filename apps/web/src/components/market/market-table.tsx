"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { MarketRow } from "@/lib/market/view";
import { Icon } from "../icons";
import { compact, Delta, LevelPill, SignalBar, Spark, SubnetMark, tao } from "./bits";

type Key = "rank" | "name" | "price" | "change1h" | "change24h" | "change7d" | "change30d" | "marketCap" | "volume24hUsd" | "emission" | "structural" | "signal";
const COLS: { key: Key; label: string; className?: string; title?: string }[] = [
  { key: "rank", label: "#", className: "w-10" },
  { key: "name", label: "Subnet" },
  { key: "price", label: "Price τ" },
  { key: "change1h", label: "1H" },
  { key: "change24h", label: "24H" },
  { key: "change7d", label: "7D" },
  { key: "change30d", label: "30D" },
  { key: "marketCap", label: "M. cap" },
  { key: "volume24hUsd", label: "Vol 24h" },
  { key: "emission", label: "Emission" },
  { key: "structural", label: "Structure", title: "vibit structural score: holders, control, miners, liquidity, deregistration (higher is safer)" },
  { key: "signal", label: "Signal", title: "vibit market signal −100..100: momentum, price vs moving price, net TAO flow" },
];
const SIZES = [10, 25, 100, 0] as const;

// Favourites live in localStorage; useSyncExternalStore keeps the server render empty and the client in sync across tabs.
const FAV_KEY = "vibit.market.favs";
const listeners = new Set<() => void>();
const readFavs = () => (typeof window === "undefined" ? "[]" : (localStorage.getItem(FAV_KEY) ?? "[]"));
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
function toggleFav(id: number) {
  const s = new Set<number>(JSON.parse(readFavs()));
  if (s.has(id)) s.delete(id);
  else s.add(id);
  localStorage.setItem(FAV_KEY, JSON.stringify([...s]));
  listeners.forEach((l) => l());
}

export function MarketTable({ rows, taoUsd }: { rows: MarketRow[]; taoUsd: number }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "marketCap", dir: -1 });
  const [size, setSize] = useState<(typeof SIZES)[number]>(25);
  const [page, setPage] = useState(0);
  const [onlyFav, setOnlyFav] = useState(false);
  const favRaw = useSyncExternalStore(subscribe, readFavs, () => "[]");
  const favs = useMemo(() => new Set<number>(JSON.parse(favRaw)), [favRaw]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/^sn/, "");
    const f = rows.filter((r) => (!onlyFav || favs.has(r.netuid)) && (!term || r.name.toLowerCase().includes(term) || String(r.netuid) === term || r.symbol === q.trim()));
    const val = (r: MarketRow) => (sort.key === "name" ? r.name.toLowerCase() : (r[sort.key] ?? Number.NEGATIVE_INFINITY));
    return [...f].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, q, sort, onlyFav, favs]);

  const pages = size ? Math.max(1, Math.ceil(list.length / size)) : 1;
  const cur = Math.min(page, pages - 1);
  const shown = size ? list.slice(cur * size, cur * size + size) : list;
  const by = (key: Key) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" || key === "rank" ? 1 : -1 }));
    setPage(0);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 focus-within:border-accent sm:max-w-md">
          <Icon name="search" className="size-4 text-muted" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Search by name, symbol or netuid"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
            aria-label="Search subnets"
          />
        </label>
        <button onClick={() => setOnlyFav((v) => !v)} aria-pressed={onlyFav} className={`grid size-9 place-items-center rounded-lg border ${onlyFav ? "border-warn bg-warn-soft text-warn" : "border-line text-muted hover:text-fg"}`} title="Show favourites only">
          <Star filled={onlyFav} />
        </button>
        <div className="ml-auto flex rounded-lg bg-surface p-0.5" role="group" aria-label="Rows per page">
          {SIZES.map((s) => (
            <button
              key={s}
              onClick={() => {
                setSize(s);
                setPage(0);
              }}
              aria-pressed={size === s}
              className={`rounded-md px-2.5 py-1 text-xs ${size === s ? "bg-panel font-semibold shadow-sm" : "text-muted hover:text-fg"}`}
            >
              {s || "All"}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] tracking-wide text-muted uppercase">
              <th className="w-8 px-2 py-2" />
              {COLS.map((c) => (
                <th key={c.key} className={`px-2 py-2 font-medium ${c.key === "name" ? "" : "text-right"} ${c.className ?? ""}`} title={c.title} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  <button onClick={() => by(c.key)} className={`inline-flex items-center gap-1 uppercase hover:text-fg ${sort.key === c.key ? "text-fg" : ""}`}>
                    {c.label}
                    {sort.key === c.key && <span aria-hidden>{sort.dir === 1 ? "↑" : "↓"}</span>}
                  </button>
                </th>
              ))}
              <th className="px-2 py-2 text-right font-medium">7D</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => (
              <tr key={r.netuid} className="group hover:bg-surface-2">
                <td className="px-2 py-2.5">
                  <button onClick={() => toggleFav(r.netuid)} aria-label={favs.has(r.netuid) ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`} className={favs.has(r.netuid) ? "text-warn" : "text-edge hover:text-muted"}>
                    <Star filled={favs.has(r.netuid)} />
                  </button>
                </td>
                <td className="px-2 py-2.5 text-right font-mono text-xs text-muted tabular-nums">{r.rank}</td>
                <td className="px-2 py-2.5">
                  <Link href={`/market/${r.netuid}`} className="flex items-center gap-2.5">
                    <SubnetMark netuid={r.netuid} name={r.name} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium group-hover:underline">{r.name}</span>
                      <span className="font-mono text-[11px] text-muted">SN{r.netuid}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  <div>{tao(r.price)}</div>
                  <div className="text-[11px] text-muted">${(r.price * taoUsd).toFixed(2)}</div>
                </td>
                <td className="px-2 py-2.5 text-right">
                  <Delta v={r.change1h} />
                </td>
                <td className="px-2 py-2.5 text-right">
                  <Delta v={r.change24h} />
                </td>
                <td className="px-2 py-2.5 text-right">
                  <Delta v={r.change7d} />
                </td>
                <td className="px-2 py-2.5 text-right">
                  <Delta v={r.change30d} />
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  <div>${compact(r.marketCapUsd)}</div>
                  <div className="text-[11px] text-muted">τ {compact(r.marketCap)}</div>
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  <div>${compact(r.volume24hUsd)}</div>
                  <div className="text-[11px] text-muted">τ {compact(r.volume24h)}</div>
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">{r.emission.toFixed(2)}%</td>
                <td className="px-2 py-2.5 text-right">
                  <LevelPill score={r.structural} level={r.level} />
                </td>
                <td className="px-2 py-2.5">
                  <SignalBar v={r.signal} />
                </td>
                <td className="px-2 py-2.5">
                  <Spark points={r.sparkline} up={(r.change7d ?? 0) >= 0} />
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Link href={`/market/${r.netuid}/trade`} className="rounded-md border border-line px-2 py-1 text-xs font-medium hover:border-edge hover:bg-surface">
                    Check
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="px-4 py-10 text-center text-sm text-muted">{onlyFav ? "No favourites yet. Star a subnet to keep it here." : "No subnet matches that search."}</p>}
      </div>
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-muted" aria-label="Pages">
          <span className="tabular-nums">
            {cur * size + 1}–{Math.min(list.length, cur * size + size)} of {list.length}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(cur - 1)} disabled={cur === 0} className="rounded-md border border-line px-2 py-1 disabled:opacity-40" aria-label="Previous page">
              ←
            </button>
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} onClick={() => setPage(i)} aria-current={i === cur ? "page" : undefined} className={`min-w-7 rounded-md px-2 py-1 tabular-nums ${i === cur ? "bg-fg text-panel" : "hover:bg-surface"}`}>
                {i + 1}
              </button>
            ))}
            <button onClick={() => setPage(cur + 1)} disabled={cur >= pages - 1} className="rounded-md border border-line px-2 py-1 disabled:opacity-40" aria-label="Next page">
              →
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

const Star = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" strokeLinejoin="round" />
  </svg>
);
