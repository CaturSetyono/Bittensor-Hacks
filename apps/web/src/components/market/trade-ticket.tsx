"use client";

import { useMemo, useState } from "react";
import { checkTrade, type Flag, type Level, type TradeCheck } from "@/lib/market/risk";
import type { SubnetMarket } from "@/lib/market/taoswap";

const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;
const BOX = { ok: "border-ok/40 bg-ok-soft text-ok", warn: "border-warn/40 bg-warn-soft text-warn", bad: "border-bad/40 bg-bad-soft text-bad", neutral: "border-line bg-surface text-muted" } as const;
const EXPIRY = [1, 7, 30] as const;
const SLIPS = [0.001, 0.005, 0.01, 0.03] as const;

/**
 * Buy/sell ticket that checks the risk of an order instead of placing it.
 * The check runs in the browser on the pool figures from the server render (constant product, see lib/market/risk.ts).
 */
export function TradeTicket({ subnet, vol, structural, signal, initialSide = "buy", initialType = "market" }: { subnet: SubnetMarket; vol: number | null; structural: { score: number; level: Level }; signal: number; initialSide?: "buy" | "sell"; initialType?: "market" | "limit" }) {
  const spot = subnet.alphaInPool > 0 ? subnet.taoInPool / subnet.alphaInPool : subnet.price;
  const [type, setType] = useState<"market" | "limit">(initialType);
  const [side, setSide] = useState<"buy" | "sell">(initialSide);
  const [amount, setAmount] = useState("");
  const [limit, setLimit] = useState(spot.toPrecision(6));
  const [slippage, setSlippage] = useState(0.005);
  const [expiry, setExpiry] = useState<(typeof EXPIRY)[number]>(7);
  const [result, setResult] = useState<TradeCheck | null>(null);
  const [explain, setExplain] = useState<{ text: string; source: "chutes" | "template" } | "loading" | null>(null);

  const amt = Number(amount);
  const lp = Number(limit);
  const unitIn = side === "buy" ? "τ" : "α";
  const steps = side === "buy" ? [-20, -10, -5, -3, -2, -1] : [1, 2, 3, 5, 10, 20];
  const preview = useMemo(() => {
    if (!(amt > 0)) return null;
    return checkTrade(subnet, { side, type, amount: amt, limitPrice: type === "limit" ? lp : undefined, slippage, expiryDays: expiry }, vol, structural, signal);
  }, [amt, lp, side, type, slippage, expiry, subnet, vol, structural, signal]);

  const reset = () => {
    setResult(null);
    setExplain(null);
  };
  const run = async () => {
    setResult(preview);
    if (!preview) return;
    // The figures are computed here; the server repeats the check and adds a plain-language explanation (Chutes, SN64).
    setExplain("loading");
    try {
      const res = await fetch(`/api/v1/market/${subnet.netuid}/check`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ side, type, amount: amt, limitPrice: type === "limit" ? lp : undefined, slippage, expiryDays: expiry }),
      });
      const body = (await res.json()) as { explanation?: { text: string; source: "chutes" | "template" } };
      setExplain(res.ok && body.explanation ? body.explanation : null);
    } catch {
      setExplain(null);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-4 border-b border-line px-4 pt-3" role="tablist" aria-label="Order type">
        {(["market", "limit"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={type === t}
            onClick={() => {
              setType(t);
              reset();
            }}
            className={`-mb-px border-b-2 pb-2.5 text-sm capitalize ${type === t ? "border-fg font-semibold" : "border-transparent text-muted hover:text-fg"}`}
          >
            {t}
          </button>
        ))}
        <span className="ml-auto pb-2.5 text-[11px] text-muted">Risk check, no order</span>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              onClick={() => {
                setSide(s);
                setLimit(spot.toPrecision(6));
                reset();
              }}
              aria-pressed={side === s}
              className={`rounded-md py-2 text-sm font-semibold capitalize ${side === s ? (s === "buy" ? "bg-ok text-panel" : "bg-bad text-panel") : "text-muted hover:text-fg"}`}
            >
              {s}
            </button>
          ))}
        </div>

        {type === "limit" && (
          <div className="rounded-lg border border-line bg-surface-2 p-3">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>Limit price</span>
              <button onClick={() => setLimit(spot.toPrecision(6))} className="font-mono hover:text-fg">
                spot {spot.toPrecision(6)}
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="font-mono text-xs text-muted">1 α =</span>
              <input value={limit} onChange={(e) => (setLimit(e.target.value), reset())} inputMode="decimal" className="min-w-0 flex-1 bg-transparent font-mono text-lg tabular-nums outline-none" aria-label="Limit price in TAO per alpha" />
              <span className="font-mono text-xs text-muted">τ</span>
            </div>
            <div className="mt-2 grid grid-cols-6 gap-1">
              {steps.map((p) => (
                <button key={p} onClick={() => (setLimit((spot * (1 + p / 100)).toPrecision(6)), reset())} className="rounded-md border border-line py-1 font-mono text-[11px] text-muted hover:border-edge hover:text-fg">
                  {p > 0 ? "+" : ""}
                  {p}%
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg border border-line bg-surface-2 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>{side === "buy" ? "You pay" : "You sell"}</span>
            <span className="font-mono">{unitIn === "τ" ? "TAO" : `SN${subnet.netuid} alpha`}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <input value={amount} onChange={(e) => (setAmount(e.target.value), reset())} inputMode="decimal" placeholder="0" className="min-w-0 flex-1 bg-transparent font-mono text-2xl tabular-nums outline-none placeholder:text-edge" aria-label={`Amount in ${unitIn}`} />
            <span className="font-mono text-sm text-muted">{unitIn}</span>
          </div>
          <div className="mt-2 flex gap-1">
            {(side === "buy" ? [1, 10, 100, 1000] : [100, 1000, 10000, 100000]).map((v) => (
              <button key={v} onClick={() => (setAmount(String(v)), reset())} className="rounded-md border border-line px-2 py-0.5 font-mono text-[11px] text-muted hover:border-edge hover:text-fg">
                {v.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </div>

        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-muted">Slippage tolerance</dt>
            <dd className="flex gap-1">
              {SLIPS.map((s) => (
                <button key={s} onClick={() => (setSlippage(s), reset())} aria-pressed={slippage === s} className={`rounded px-1.5 py-0.5 font-mono ${slippage === s ? "bg-fg text-panel" : "text-muted hover:text-fg"}`}>
                  {(s * 100).toFixed(1)}%
                </button>
              ))}
            </dd>
          </div>
          {type === "limit" && (
            <div className="flex items-center justify-between">
              <dt className="text-muted">Expires in</dt>
              <dd className="flex gap-1">
                {EXPIRY.map((d) => (
                  <button key={d} onClick={() => (setExpiry(d), reset())} aria-pressed={expiry === d} className={`rounded px-1.5 py-0.5 font-mono ${expiry === d ? "bg-fg text-panel" : "text-muted hover:text-fg"}`}>
                    {d}d
                  </button>
                ))}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between">
            <dt className="text-muted">You get (est.)</dt>
            <dd className="font-mono tabular-nums">{preview ? `${preview.receive.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${preview.receiveUnit}` : "—"}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Avg price</dt>
            <dd className="font-mono tabular-nums">{preview ? `${preview.execPrice.toPrecision(6)} τ` : "—"}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Order type</dt>
            <dd className="capitalize">
              {type} {side}
            </dd>
          </div>
        </dl>

        <button onClick={run} disabled={!preview} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-fg text-sm font-semibold text-panel transition hover:opacity-90 disabled:opacity-40">
          Check risk
        </button>
        <p className="text-[11px] leading-relaxed text-muted">vibit does not hold keys or place orders. The check simulates the swap against the pool and scores the subnet.</p>
      </div>

      {result && <Result r={result} explain={explain} />}
    </div>
  );
}

function Result({ r, explain }: { r: TradeCheck; explain: { text: string; source: "chutes" | "template" } | "loading" | null }) {
  return (
    <div className="rise border-t border-line p-4" aria-live="polite">
      <div className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${BOX[r.verdict]}`}>{r.headline}</div>
      {explain && (
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {explain === "loading" ? (
            "Writing an explanation…"
          ) : (
            <>
              {explain.text} <span className="font-mono text-[10px]">· {explain.source === "chutes" ? "Chutes SN64" : "template"}</span>
            </>
          )}
        </p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Fig label="Impact" value={`${(r.impact * 100).toFixed(2)}%`} />
        <Fig label="Pool share" value={`${(r.poolShare * 100).toFixed(2)}%`} />
        <Fig label="Fill chance" value={r.fillProbability === null ? "now" : `${Math.round(r.fillProbability * 100)}%`} />
      </div>
      <ul className="mt-3 space-y-2">
        {r.checks.map((c: Flag) => (
          <li key={c.label} className="flex gap-2.5 text-xs">
            <span className={`mt-1 size-2 shrink-0 rounded-full ${DOT[c.tone]}`} />
            <span>
              <span className="font-medium">{c.label}.</span> <span className="text-muted">{c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Fig = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-surface px-2 py-2">
    <div className="text-[10px] text-muted uppercase">{label}</div>
    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">{value}</div>
  </div>
);
