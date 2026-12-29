import Link from "next/link";
import type { Explanation } from "@/lib/market/explain";
import type { Governance } from "@/lib/market/governance";
import { CallList, SourceBadge } from "../ui";
import { compact, LevelPill } from "./bits";

const DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** Takeover risk, owner activity and large sells for one subnet. */
export function GovernancePanel({ g, explanation }: { g: Governance; explanation?: Pick<Explanation, "text" | "source"> }) {
  const t = g.takeover;
  const inv = g.investigation;
  const ciCall = g.calls.find((c) => c.subnet === "chaininsights" && c.operation === "subnet_activity") ?? g.calls.find((c) => c.subnet === "chaininsights");
  const used = t?.thresholdUsedPct ?? null;
  const o = g.owner30d;
  const b = g.bigSells7d;
  return (
    <section id="governance" className="scroll-mt-4 rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Governance and owner activity</h2>
          <p className="mt-0.5 text-xs text-muted">Can someone take this subnet over, and is its owner selling? Security view, higher is safer.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded px-1 py-px text-[10px] font-semibold uppercase ${g.source === "live" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{g.source}</span>
          <LevelPill score={g.score} level={g.level} />
        </div>
      </div>

      {explanation && (
        <div className="flex gap-3 border-b border-line px-4 py-3">
          <p className="flex-1 text-sm leading-relaxed">{explanation.text}</p>
          <span className="shrink-0 self-start rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted" title={explanation.source === "chutes" ? "Written by Chutes (SN64) from the findings below" : "Template: Chutes is not live"}>
            {explanation.source === "chutes" ? "Chutes · SN64" : "template"}
          </span>
        </div>
      )}

      <div className="grid gap-px bg-line lg:grid-cols-3">
        <div className="bg-panel p-4">
          <h3 className="text-xs font-semibold">Takeover</h3>
          {!t ? (
            <p className="mt-2 text-xs text-muted">No conviction data.</p>
          ) : (
            <>
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className={`rounded-md px-1.5 py-0.5 font-medium ${!t.king ? "bg-warn-soft text-warn" : t.kingIsOwner ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{!t.king ? "No king" : t.kingIsOwner ? "Owner is king" : "Challenger is king"}</span>
                {t.contested && <span className="text-muted">contested · {t.lockers} lockers</span>}
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-muted">
                  <span>King&apos;s conviction vs bar</span>
                  <span className="font-mono tabular-nums">{used === null ? "—" : `${Math.round(used)}%`}</span>
                </div>
                <div className="relative mt-1.5 h-2 rounded-full bg-surface">
                  {used !== null && <div className={`h-2 rounded-full ${t.kingIsOwner ? "bg-ok" : "bg-bad"}`} style={{ width: `${Math.min(100, used)}%` }} />}
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                {t.king && (
                  <Row k="King hotkey" v={<span className="font-mono" title={t.king}>{short(t.king)}</span>} />
                )}
                <Row k="King's share" v={t.kingShare === null ? "—" : `${Math.round(t.kingShare)}%`} />
                <Row k="Top challenger" v={t.challengerShare === null ? "—" : `${t.challengerShare.toFixed(1)}%`} />
                <Row k="Takeover possible" v={t.eligible === null ? "unknown" : t.eligible ? (t.kingIsOwner ? "yes, owner holds" : "yes") : "no"} />
                {t.etaDays !== null && t.etaDays > 0 && <Row k="Bar cleared in" v={`~${Math.round(t.etaDays)} days`} />}
                {t.unlocking !== null && t.unlocking > 0 && <Row k="Unlocking" v={`${compact(t.unlocking)} α`} />}
              </dl>
            </>
          )}
        </div>

        <div className="bg-panel p-4">
          <h3 className="text-xs font-semibold">Owner trades · {o.windowDays} days</h3>
          {g.owner && (
            <Link href={`/governance/account/${g.owner}`} className="mt-1 block font-mono text-[11px] text-muted underline-offset-2 hover:text-fg hover:underline" title={g.owner}>
              coldkey {short(g.owner)}
            </Link>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Fig label="Sold" value={`${compact(o.sold)} τ`} tone={o.sold > 0 ? "bad" : undefined} />
            <Fig label="Bought" value={`${compact(o.bought)} τ`} tone={o.bought > 0 ? "ok" : undefined} />
            <Fig label="Net" value={`${o.net > 0 ? "+" : ""}${compact(o.net)} τ`} tone={o.net < 0 ? "bad" : o.net > 0 ? "ok" : undefined} />
          </div>
          {o.trades.length ? (
            <ul className="mt-3 space-y-1 font-mono text-[11px] tabular-nums">
              {o.trades.slice(0, 6).map((tr, i) => (
                <li key={`${tr.at}-${i}`} className="flex justify-between gap-2">
                  <span className="text-muted">{tr.at.slice(0, 10)}</span>
                  <span className={tr.side === "buy" ? "text-ok" : "text-bad"}>{tr.side}</span>
                  <span>{compact(tr.tao)} τ</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted">No owner trades in this window.</p>
          )}
        </div>

        <div className="bg-panel p-4">
          <h3 className="text-xs font-semibold">Large sells · 7 days</h3>
          <p className="mt-1 text-[11px] text-muted">
            Sells of {compact(b.minTao)} τ or more (0.5% of the pool, at least 100 τ).
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Fig label="Sells" value={String(b.count)} />
            <Fig label="Total" value={`${compact(b.total)} τ`} tone={b.total > 0 ? "bad" : undefined} />
            <Fig label="By owner" value={`${compact(b.byOwner)} τ`} tone={b.byOwner > 0 ? "bad" : undefined} />
          </div>
          {b.sellers.length > 0 && (
            <ul className="mt-3 space-y-1 font-mono text-[11px] tabular-nums">
              {b.sellers.slice(0, 6).map((s) => (
                <li key={s.account} className="flex justify-between gap-2">
                  <span className={s.isOwner ? "font-semibold text-bad" : "text-muted"} title={s.account}>
                    {short(s.account)}
                    {s.isOwner ? " owner" : ""}
                  </span>
                  <span className="text-muted">×{s.count}</span>
                  <span>{compact(s.tao)} τ</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-line">
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
          <h3 className="text-xs font-semibold">Chain Insights investigation</h3>
          <span className="font-mono text-[11px] text-muted">SN134 · Bittensor graph</span>
          {ciCall && <SourceBadge source={g.investigationRecorded ? "mock" : ciCall.source} title={g.investigationRecorded ? "Live read failed; showing the recording from 29 Dec 2026" : undefined} />}
          {inv && <span className="text-[11px] text-muted">last {Math.round(inv.window.hours / 24)} days · {inv.subnet}</span>}
        </div>
        {inv && g.investigationError && <p className="px-4 pt-2 text-[11px] text-warn">Live read failed ({g.investigationError}). Showing the recording from 29 Dec 2026.</p>}
        {!inv ? (
          <p className="px-4 py-3 text-xs text-muted">{g.investigationError ? `Not read: ${g.investigationError}` : "The graph has no active registration for this subnet."} The checks above still come from market data.</p>
        ) : (
          <div className="grid gap-px bg-line lg:grid-cols-3">
            <div className="bg-panel p-4">
              <h4 className="text-[11px] font-semibold tracking-wide text-muted uppercase">Owner coldkeys</h4>
              <ul className="mt-2 space-y-2 text-xs">
                {inv.owners.map((ow) => (
                  <li key={ow.coldkey}>
                    <Link href={`/governance/account/${ow.coldkey}`} className="font-mono hover:underline" title={ow.coldkey}>
                      {short(ow.coldkey)}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {ow.labels.map((l) => (
                        <span key={l} className={`rounded px-1.5 py-px text-[10px] ${ow.riskLabels.includes(l) && ow.riskLevels[ow.riskLabels.indexOf(l)] !== "low" ? "bg-bad-soft text-bad" : "bg-surface text-muted"}`}>
                          {l}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
                {!inv.owners.length && <li className="text-muted">No owner in the graph.</li>}
              </ul>
              {inv.ownerFlows.length > 0 && (
                <>
                  <h4 className="mt-4 text-[11px] font-semibold tracking-wide text-muted uppercase">Where owner money went</h4>
                  <ul className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                    {inv.ownerFlows.slice(0, 5).map((f) => (
                      <li key={f.from + f.to} className="flex items-baseline gap-2">
                        <Link href={`/governance/account/${f.to}`} className={`shrink-0 whitespace-nowrap hover:underline ${f.riskLevels.some((l) => l === "high" || l === "critical") ? "text-bad" : "text-muted"}`} title={`${f.to} ${f.labels.join(", ")}`}>
                          {short(f.to)}
                        </Link>
                        <span className="min-w-0 flex-1 truncate font-sans text-muted" title={f.labels.join(", ")}>
                          {f.labels.filter((l) => l !== "Coldkey").slice(0, 2).join(" · ")}
                        </span>
                        <span className="shrink-0">${compact(f.usd)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div className="bg-panel p-4">
              <h4 className="text-[11px] font-semibold tracking-wide text-muted uppercase">Sandwich trades</h4>
              <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                <Fig label="Detected" value={`${inv.sandwiches.length}${inv.sandwiches.length >= 10 ? "+" : ""}`} tone={inv.sandwiches.length >= 5 ? "bad" : undefined} />
                <Fig label="Victim trades" value={`${compact(inv.sandwiches.reduce((a, x) => a + x.victimTao, 0))} τ`} />
              </div>
              <ul className="mt-3 space-y-1 font-mono text-[11px] tabular-nums">
                {inv.sandwiches.slice(0, 5).map((x) => (
                  <li key={`${x.block}-${x.actor}`} className="flex justify-between gap-2" title={`block ${x.block}, ${x.shape}`}>
                    <span className="text-muted">{x.at.slice(5, 16).replace("T", " ")}</span>
                    <Link href={`/governance/account/${x.actor}`} className="hover:underline">
                      {short(x.actor)}
                    </Link>
                    <span>{compact(x.victimTao)} τ</span>
                  </li>
                ))}
                {!inv.sandwiches.length && <li className="font-sans text-xs text-muted">None detected.</li>}
              </ul>
            </div>
            <div className="bg-panel p-4">
              <h4 className="text-[11px] font-semibold tracking-wide text-muted uppercase">Biggest net flows</h4>
              {inv.summary && (
                <p className="mt-2 text-xs text-muted">
                  Buys {compact(inv.summary.buyTao)} τ · sells {compact(inv.summary.sellTao)} τ · {inv.summary.buys + inv.summary.sells} trades
                </p>
              )}
              <ul className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                {[...inv.wallets]
                  .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
                  .slice(0, 6)
                  .map((w) => (
                    <li key={w.coldkey} className="flex justify-between gap-2">
                      <Link href={`/governance/account/${w.coldkey}`} className="text-muted hover:underline" title={w.coldkey}>
                        {short(w.coldkey)}
                      </Link>
                      <span className={w.net < 0 ? "text-bad" : "text-ok"}>
                        {w.net > 0 ? "+" : ""}
                        {compact(w.net)} τ
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      <ul className="grid gap-x-6 gap-y-2 border-t border-line p-4 text-xs sm:grid-cols-2">
        {g.flags.map((f) => (
          <li key={f.label + f.detail} className="flex gap-2.5">
            <span className={`mt-1 size-2 shrink-0 rounded-full ${DOT[f.tone]}`} />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{f.label}.</span> <span className="text-muted">{f.detail}</span>
            </span>
            {f.weight > 0 && <span className="font-mono text-bad tabular-nums">−{f.weight}</span>}
          </li>
        ))}
      </ul>
      {g.calls.length > 0 && (
        <div className="border-t border-line">
          <p className="px-4 pt-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Subnet calls behind this check</p>
          <CallList calls={g.calls} />
        </div>
      )}
    </section>
  );
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-2">
    <dt className="text-muted">{k}</dt>
    <dd className="tabular-nums">{v}</dd>
  </div>
);

const Fig = ({ label, value, tone }: { label: string; value: string; tone?: "ok" | "bad" }) => (
  <div className="rounded-lg bg-surface px-1.5 py-2">
    <div className="text-[10px] text-muted uppercase">{label}</div>
    <div className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${tone === "bad" ? "text-bad" : tone === "ok" ? "text-ok" : ""}`}>{value}</div>
  </div>
);
