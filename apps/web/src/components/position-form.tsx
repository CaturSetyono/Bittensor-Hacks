"use client";

import { useState } from "react";
import { ErrorNote, money, Panel, pct, Stat } from "./ui";

type Result = {
  risk: { liquidationPrice: number; liquidationProbability: number; var95: number; pnlAtMedian: number; horizon: string; method: string };
  synthTable: { rows: { priceChange: string; long: Record<string, number>; short: Record<string, number> }[] } | null;
};

export function PositionForm({ asset, horizon, spot }: { asset: string; horizon: string; spot: number }) {
  const [side, setSide] = useState<"long" | "short">("long");
  const [entry, setEntry] = useState(String(Number(spot.toPrecision(6))));
  const [size, setSize] = useState("1000");
  const [leverage, setLeverage] = useState("5");
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/v1/position", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ asset, horizon, side, entry: Number(entry), size: Number(size), leverage: Number(leverage) }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      setRes(body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const field = "h-9 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-sm tabular-nums outline-none focus:border-accent";
  return (
    <Panel title="Position risk simulator" sub={`Liquidation probability and 95% value at risk over ${horizon}, from the Synth fan.`}>
      <form onSubmit={run} className="grid gap-3 p-4 sm:grid-cols-5">
        <label className="text-xs text-muted">
          Side
          <select value={side} onChange={(e) => setSide(e.target.value as "long" | "short")} className={`${field} mt-1`}>
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>
        </label>
        <label className="text-xs text-muted">
          Entry price
          <input inputMode="decimal" value={entry} onChange={(e) => setEntry(e.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="text-xs text-muted">
          Margin (USD)
          <input inputMode="decimal" value={size} onChange={(e) => setSize(e.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="text-xs text-muted">
          Leverage
          <input inputMode="decimal" value={leverage} onChange={(e) => setLeverage(e.target.value)} className={`${field} mt-1`} />
        </label>
        <button disabled={busy} className="mt-5 h-9 rounded-lg bg-fg text-sm font-medium text-bg disabled:opacity-60">
          {busy ? "Computing…" : "Compute risk"}
        </button>
      </form>
      {err && (
        <div className="px-4 pb-4">
          <ErrorNote>{err}</ErrorNote>
        </div>
      )}
      {res && (
        <div className="space-y-3 border-t border-line p-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Liquidation price" value={money(res.risk.liquidationPrice)} />
            <Stat label={`Liquidation probability (${res.risk.horizon})`} value={pct(res.risk.liquidationProbability, 1)} tone={res.risk.liquidationProbability > 0.2 ? "bad" : res.risk.liquidationProbability > 0.05 ? "warn" : "ok"} />
            <Stat label="95% value at risk" value={`$${money(res.risk.var95)}`} />
            <Stat label="P&L at median" value={`$${money(res.risk.pnlAtMedian)}`} tone={res.risk.pnlAtMedian >= 0 ? "ok" : "bad"} />
          </div>
          <p className="text-[11px] text-muted">Method: {res.risk.method}. An estimate, not a guarantee.</p>
          {res.synthTable && (
            <div className="overflow-x-auto">
              <p className="mb-1 text-xs font-medium">Synth liquidation probabilities by price move (hours ahead)</p>
              <table className="w-full text-xs tabular-nums">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1 text-left font-normal">Move</th>
                    {Object.keys(res.synthTable.rows[0]?.long ?? {}).map((h) => (
                      <th key={h} className="py-1 text-right font-normal">
                        long {h}h
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {res.synthTable.rows.map((r) => (
                    <tr key={r.priceChange} className="border-t border-line">
                      <td className="py-1">{r.priceChange}</td>
                      {Object.values(r.long).map((p, i) => (
                        <td key={i} className="py-1 text-right">
                          {pct(p, 1)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
