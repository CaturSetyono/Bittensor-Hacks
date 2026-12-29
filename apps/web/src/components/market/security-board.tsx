"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { compact, LevelPill, SubnetMark } from "./bits";

export type BoardRow = {
  netuid: number;
  name: string;
  rank: number;
  structural: number;
  level: "low" | "elevated" | "high";
  top10: number | null;
  nakamoto: number | null;
  activeMiners: number | null;
  taoInPool: number;
  deregRisk: string | null;
  immune: boolean;
  ownerCut: number | null;
  holders: number | null;
  topFlag: string | null;
};

const FILTERS: { id: string; label: string; test: (r: BoardRow) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "high", label: "High risk", test: (r) => r.level === "high" },
  { id: "miners", label: "No miners", test: (r) => r.activeMiners === 0 },
  { id: "thin", label: "Thin pool (< 1K τ)", test: (r) => r.taoInPool < 1000 },
  { id: "conc", label: "Top 10 > 80%", test: (r) => (r.top10 ?? 0) > 0.8 },
  { id: "control", label: "≤ 2 hold a majority", test: (r) => r.nakamoto !== null && r.nakamoto <= 2 && r.nakamoto > 0 },
  { id: "dereg", label: "Deregistration risk", test: (r) => !r.immune && ["high", "critical", "medium"].includes((r.deregRisk ?? "").toLowerCase()) },
];

/** Every subnet ordered from the weakest structure up, with quick filters. */
export function SecurityBoard({ rows }: { rows: BoardRow[] }) {
  const [f, setF] = useState("high");
  const [q, setQ] = useState("");
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((x) => [x.id, rows.filter(x.test).length])), [rows]);
  const list = useMemo(() => {
    const flt = FILTERS.find((x) => x.id === f)!;
    const term = q.trim().toLowerCase().replace(/^sn/, "");
    return rows.filter((r) => flt.test(r) && (!term || r.name.toLowerCase().includes(term) || String(r.netuid) === term)).sort((a, b) => a.structural - b.structural || a.rank - b.rank);
  }, [rows, f, q]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        {FILTERS.map((x) => (
          <button key={x.id} onClick={() => setF(x.id)} aria-pressed={f === x.id} className={`rounded-full border px-3 py-1 text-xs ${f === x.id ? "border-fg bg-fg font-medium text-panel" : "border-line text-muted hover:text-fg"}`}>
            {x.label} <span className="font-mono opacity-70">{counts[x.id]}</span>
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a subnet" aria-label="Find a subnet" className="ml-auto h-8 w-44 rounded-lg border border-line bg-surface-2 px-2.5 text-xs outline-none focus:border-accent" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] tracking-wide text-muted uppercase">
              <th className="px-4 py-2 font-medium">Subnet</th>
              <th className="px-2 py-2 text-right font-medium">Structure</th>
              <th className="px-2 py-2 text-right font-medium">Top 10</th>
              <th className="px-2 py-2 text-right font-medium">Majority</th>
              <th className="px-2 py-2 text-right font-medium">Miners</th>
              <th className="px-2 py-2 text-right font-medium">Pool</th>
              <th className="px-2 py-2 font-medium">Dereg</th>
              <th className="px-2 py-2 font-medium">Main finding</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((r) => (
              <tr key={r.netuid} className="hover:bg-surface-2">
                <td className="px-4 py-2.5">
                  <Link href={`/market/${r.netuid}#governance`} className="flex items-center gap-2.5">
                    <SubnetMark netuid={r.netuid} name={r.name} size="size-7" />
                    <span>
                      <span className="block font-medium">{r.name}</span>
                      <span className="font-mono text-[11px] text-muted">SN{r.netuid} · rank {r.rank}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-2 py-2.5 text-right">
                  <LevelPill score={r.structural} level={r.level} />
                </td>
                <td className={`px-2 py-2.5 text-right font-mono tabular-nums ${(r.top10 ?? 0) > 0.8 ? "text-bad" : ""}`}>{r.top10 === null ? "—" : `${Math.round(r.top10 * 100)}%`}</td>
                <td className={`px-2 py-2.5 text-right font-mono tabular-nums ${r.nakamoto !== null && r.nakamoto <= 2 ? "text-bad" : ""}`}>{r.nakamoto ?? "—"}</td>
                <td className={`px-2 py-2.5 text-right font-mono tabular-nums ${r.activeMiners === 0 ? "text-bad" : ""}`}>{r.activeMiners ?? "—"}</td>
                <td className={`px-2 py-2.5 text-right font-mono tabular-nums ${r.taoInPool < 1000 ? "text-bad" : ""}`}>{compact(r.taoInPool)} τ</td>
                <td className="px-2 py-2.5 text-xs capitalize">{r.immune ? "immune" : (r.deregRisk ?? "—")}</td>
                <td className="max-w-80 truncate px-2 py-2.5 text-xs text-muted" title={r.topFlag ?? ""}>
                  {r.topFlag ?? "—"}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/market/${r.netuid}#governance`} className="rounded-md border border-line px-2 py-1 text-xs font-medium hover:border-edge hover:bg-surface">
                    Governance
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="px-4 py-10 text-center text-sm text-muted">No subnet matches.</p>}
      </div>
    </div>
  );
}
