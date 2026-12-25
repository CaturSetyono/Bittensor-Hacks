"use client";

import { useEffect, useRef, useState } from "react";
import { Halftone } from "./halftone";

export type SpotRow = { label: string; value: string; source: string; live: boolean; hash: string | null; finding?: string };
export type SpotCall = { subnet: string; operation: string; endpoint: string; source: string; latency: string; input: string; output: string; at: string };
export type SpotTier = { key: string; step: string; tag: string; rows: SpotRow[]; call: SpotCall | null };

const EASE = "cubic-bezier(.16,1,.3,1)";
const TEAL = "#3f9aa8";
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Scroll progress (0..1 over the section) at which each part happens.
const P = { converge: [0, 0.14], fill: [0.14, 0.36], claim: [0.4, 0.56], tiers: [0.56, 0.71, 0.86] } as const;
const SHEETS = [
  { label: "Price terminal", dx: -330, dy: -115, rot: -0.08 },
  { label: "Positioning dashboard", dx: 340, dy: -105, rot: 0.07 },
  { label: "News alerts", dx: -290, dy: 130, rot: -0.04 },
  { label: "Audit PDF", dx: 305, dy: 140, rot: 0.05 },
];
const CLAIM = ["One record.", "Every source.", "Nothing taken", "on trust."];

type Phase = "problem" | "claim" | "act";

/**
 * Scroll-driven story for the landing: four scattered feeds merge into one risk record, its rows fill in,
 * then each tier shows the subnet, mode and call hash behind its values. Static on small screens and with reduced motion.
 */
export function BlindSpot({ tiers, header }: { tiers: SpotTier[]; header: string }) {
  const root = useRef<HTMLElement>(null);
  const [scroll, setScroll] = useState(false);
  const [p, setP] = useState(0);
  const [manualTier, setManualTier] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    const apply = () => setScroll(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!scroll) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = root.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setP(clamp(-r.top / (r.height - window.innerHeight)));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [scroll]);

  const rows = tiers.flatMap((t, ti) => t.rows.map((r) => ({ ...r, ti })));
  const N = rows.length;

  if (!scroll) {
    const tier = manualTier;
    const dark = tier === 2;
    return (
      <section id="record" className="relative scroll-mt-16 overflow-hidden px-5 py-16 sm:px-8" style={{ color: dark ? "#fff" : "#111" }}>
        <Grounds tier={tier} />
        <div className="relative">
        <Tag dark={dark}>The blind spot</Tag>
        <h2 className="mt-5 text-[clamp(34px,8vw,56px)] leading-[1.02] font-light tracking-[-0.04em]">Every risk signal lives on a different screen.</h2>
        <p className="mt-6 max-w-xl text-[15px] leading-relaxed opacity-70">{BODY}</p>
        <div className="mt-10">
          <Card header={header} tiers={tiers} rows={rows} phase="act" revealed={N} tier={tier} fill={1} />
        </div>
        <Hud tiers={tiers} tier={tier} dark={dark} onPick={setManualTier} />
        </div>
      </section>
    );
  }

  const c = clamp((p - P.converge[0]) / (P.converge[1] - P.converge[0]));
  const f = clamp((p - P.fill[0]) / (P.fill[1] - P.fill[0]));
  const phase: Phase = p < P.claim[0] ? "problem" : p < P.claim[1] ? "claim" : "act";
  const ct = clamp((p - P.claim[0]) / (P.claim[1] - P.claim[0]));
  const tier = p < P.tiers[1] ? 0 : p < P.tiers[2] ? 1 : 2;
  const dark = phase === "act" && tier === 2;
  const revealed = phase === "problem" ? Math.floor(f * N + 0.0001) : N;

  const jump = (at: number) => {
    const el = root.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + at * (el.offsetHeight - window.innerHeight) + 2, behavior: "smooth" });
  };

  const show = (on: boolean, delay = 0): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    transform: on ? "none" : "translateY(24px)",
    transition: `opacity 600ms ${EASE} ${on ? delay : 0}ms, transform 900ms ${EASE} ${on ? delay : 0}ms`,
    pointerEvents: on ? "auto" : "none",
  });

  const cardPos: React.CSSProperties =
    phase === "problem"
      ? { left: "43vw", top: "29vh", transform: "translateX(0) scale(1)" }
      : phase === "claim"
        ? { left: "50%", top: "24vh", transform: "translateX(-50%) scale(.92)" }
        : { left: "6.5vw", top: "35vh", transform: "translateX(0) scale(1)" };

  return (
    <section id="record" ref={root} className="relative scroll-mt-16" style={{ height: "760vh" }}>
      <div className="sticky top-0 h-[100lvh] overflow-hidden bg-white" style={{ color: dark ? "#fff" : "#111", transition: `color 900ms ${EASE}` }}>
        <Grounds tier={phase === "act" ? tier : -1} />
        <hr className="absolute top-[88px] right-[4vw] left-[4vw] border-0" style={{ height: 1, background: dark ? "#ffffff80" : "#00000080" }} />

        {/* Problem copy */}
        <div className="absolute inset-0 z-20" style={show(phase === "problem")}>
          <div className="absolute top-[112px] left-[4vw]">
            <Tag>The blind spot</Tag>
          </div>
          <h2 className="absolute top-[104px] right-[4vw] left-[33.5vw] text-[4.2vw] leading-[1.02] font-light tracking-[-0.04em]">
            <span className="block">Every risk signal lives</span>
            <span className="block">on a different screen.</span>
          </h2>
          <p className="absolute bottom-[6vh] left-[4vw] w-[27vw] text-[15px] leading-relaxed text-[#444]">{BODY}</p>
        </div>

        {/* Claim words */}
        <div aria-hidden={phase !== "claim"} className="pointer-events-none absolute inset-x-0 top-[120px] z-0" style={{ opacity: phase === "claim" ? 1 : 0, transition: `opacity 500ms ${EASE}` }}>
          {CLAIM.map((w, i) => {
            const k = Math.min(1, ct * 2.6);
            const from = i % 2 ? -44 : 44;
            return (
              <div key={w} className="text-[11vw] leading-[0.95] font-light whitespace-nowrap tracking-[-0.05em]" style={{ textAlign: i === 2 ? "right" : i === 3 ? "center" : "left", paddingInline: "4vw", opacity: 0.35 + 0.65 * k, translate: `${(1 - k) * from}vw 0` }}>
                {w}
              </div>
            );
          })}
        </div>

        {/* Act copy */}
        <div style={show(phase === "act", 150)}>
          <h2 className="absolute top-[104px] left-[4vw] text-[3.9vw] leading-[1.02] font-light tracking-[-0.04em]">
            {tiers.map((t, i) => (
              <span key={t.key} className="block transition-opacity duration-500" style={{ opacity: i <= tier ? 1 : 0.3 }}>
                {t.step}
              </span>
            ))}
          </h2>
          <p className="absolute top-[116px] right-[4vw] w-[26vw] text-[15px] leading-relaxed" style={{ color: dark ? "#bdbdbd" : "#555" }}>
            Every value carries the subnet that produced it, whether the call was live, and the SHA-256 hash of what came back. Open any number in the app to see the call behind it.
          </p>
          <div className="absolute top-[38vh] right-[4vw] w-[26vw]">
            <CallPanel call={tiers[tier].call} tier={tier} dark={dark} />
          </div>
          <div className="absolute right-[4vw] bottom-[5vh]">
            <Hud tiers={tiers} tier={tier} dark={dark} onPick={(i) => jump(P.tiers[i] + 0.02)} />
          </div>
        </div>

        {/* Record card and the feeds that merge into it */}
        <div className="absolute z-10 w-[min(39vw,600px)]" style={{ ...cardPos, transformOrigin: "50% 0", transition: `left 1100ms ${EASE}, top 1100ms ${EASE}, transform 1100ms ${EASE}` }}>
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            {SHEETS.map((s, i) => {
              const e = Math.pow(clamp(1 - (c - i * 0.08) / 0.7), 2);
              return (
                <span
                  key={s.label}
                  className="absolute inset-0 flex rounded-2xl border p-5 border-[#d9d9d9] font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] text-[#6f6f6f] uppercase shadow-[0_8px_24px_#00000040]"
                  style={{
                    background: "repeating-linear-gradient(to bottom, transparent 0 30px, #f2f2f2 30px 44px), #f9f9f9",
                    transform: `translate(${s.dx * e * 0.042}vw, ${s.dy * e * 0.05}vw) rotate(${s.rot * e}turn)`,
                    opacity: phase === "problem" && e > 0.01 ? 0.35 + 0.65 * e : 0,
                    justifyContent: s.dx < 0 ? "flex-start" : "flex-end",
                    alignItems: s.dy < 0 ? "flex-start" : "flex-end",
                  }}
                >
                  {s.label}
                </span>
              );
            })}
          </div>
          <Card header={header} tiers={tiers} rows={rows} phase={phase} revealed={revealed} tier={tier} fill={f} />
        </div>
      </div>
    </section>
  );
}

const BODY =
  "A forecast sits behind a paid terminal, positioning on a dashboard, conflict risk in a news feed and the contract audit in a PDF. By the time you have read all four, the market has moved. vibit pulls them from the Bittensor subnets that produce them onto one record.";

function Tag({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] uppercase">
      <span className="size-2 rounded-full" style={{ background: dark ? "#fff" : "#111" }} />
      {children}
    </span>
  );
}

function Hud({ tiers, tier, dark, onPick }: { tiers: SpotTier[]; tier: number; dark: boolean; onPick: (i: number) => void }) {
  return (
    <nav aria-label="Record tiers" className="mt-8 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] uppercase">
      {tiers.map((t, i) => (
        <span key={t.key} className="flex items-baseline gap-3">
          <button type="button" onClick={() => onPick(i)} aria-current={i === tier ? "step" : undefined} className={`transition-opacity ${i === tier ? "underline underline-offset-[3px] opacity-100" : "opacity-60 hover:opacity-100"}`} style={{ color: dark ? "#fff" : "#111" }}>
            {String(i + 1).padStart(2, "0")} {t.step.replace(/[.,]/g, "")}
          </button>
          {i < tiers.length - 1 && <span className="opacity-50">·</span>}
        </span>
      ))}
    </nav>
  );
}

function Card({ header, tiers, rows, phase, revealed, tier, fill }: { header: string; tiers: SpotTier[]; rows: (SpotRow & { ti: number })[]; phase: Phase; revealed: number; tier: number; fill: number }) {
  const act = phase === "act";
  let idx = -1;
  return (
    <div className="relative rounded-2xl bg-[#f9f9f9] py-2 pr-2 pl-7 text-[#111] shadow-[0_2px_6px_#0000001f,0_30px_80px_#00000033]">
      {/* corner marks and perforation rail */}
      {["top-2 left-2 border-t border-l", "top-2 right-2 border-t border-r", "bottom-2 left-2 border-b border-l", "right-2 bottom-2 border-r border-b"].map((k) => (
        <span key={k} aria-hidden className={`absolute size-2 border-[#bdbdbd] ${k}`} />
      ))}
      <span aria-hidden className="absolute top-5 bottom-5 left-2.5 flex flex-col justify-between">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className="size-1.5 rounded-full border border-[#d1d1d1]" />
        ))}
      </span>

      <div className="flex items-baseline justify-between gap-4 border-b border-[#e6e6e6] px-3 pt-2 pb-2.5 font-[family-name:var(--font-land-mono)] text-[10px] tracking-[0.12em] text-[#6f6f6f] uppercase">
        <span>{header}</span>
        <span style={{ color: act ? "#6f6f6f" : TEAL }}>{act ? "Every value sourced" : `${revealed}/${rows.length} signals found`}</span>
      </div>

      <div className="relative mt-1.5 flex flex-col gap-1.5">
        {/* scan ray */}
        <span aria-hidden className="pointer-events-none absolute inset-x-[-12%] z-10 h-24 -translate-y-1/2" style={{ top: `${fill * 100}%`, opacity: phase === "problem" && fill > 0 && fill < 1 ? 1 : 0, background: "linear-gradient(to bottom, transparent, #c4ffffcc 45%, #4ea5b28c 50%, #c4ffffcc 55%, transparent)", transition: "opacity 300ms" }} />
        {tiers.map((t, ti) => {
          const current = act && ti === tier;
          const later = act && ti > tier;
          return (
            <div key={t.key} className="relative rounded-lg transition-all duration-700" style={{ background: current ? "#fff" : "transparent", boxShadow: current ? `0 0 0 1px ${TEAL}, 0 12px 40px #4ea5b233` : "none", opacity: later ? 0.45 : 1 }}>
              {current && <span className="absolute -top-2 left-3 z-10 rounded-sm px-1.5 py-px font-[family-name:var(--font-land-mono)] text-[9px] tracking-[0.12em] text-white uppercase" style={{ background: TEAL }}>{`${String(ti + 1).padStart(2, "0")} · ${t.tag}`}</span>}
              {t.rows.map((r) => {
                idx++;
                const on = idx < revealed;
                const proven = act && ti <= tier;
                return (
                  <div key={r.label} className="flex min-h-10 items-center justify-between gap-3 border-b border-[#ececec] px-3 py-2 last:border-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 font-[family-name:var(--font-land-mono)] text-[10.5px] tracking-[0.1em] text-[#555] uppercase">{r.label}</span>
                      {r.finding && !act && (
                        <span className="truncate font-[family-name:var(--font-land-mono)] text-[9.5px] tracking-[0.1em] uppercase transition-opacity duration-500" style={{ color: TEAL, opacity: on ? 1 : 0 }}>
                          ←—— {r.finding}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {proven && (
                        <>
                          <span className="inline-flex items-center gap-1 font-[family-name:var(--font-land-mono)] text-[9px] tracking-[0.1em] uppercase" style={{ color: r.live ? TEAL : "#8a8a8a" }}>
                            <span className="size-1.5 rounded-full" style={{ background: r.live ? TEAL : "#bdbdbd" }} />
                            {r.source}
                          </span>
                          {r.hash && <span className="font-[family-name:var(--font-land-mono)] text-[9px] text-[#9a9a9a]">{r.hash}</span>}
                        </>
                      )}
                      <span className="relative font-[family-name:var(--font-land-mono)] text-[12px] tabular-nums uppercase">
                        <span className="transition-opacity duration-300" style={{ opacity: on ? 1 : 0 }}>
                          {r.value}
                        </span>
                        <span aria-hidden className="absolute top-1/2 right-0 h-2 w-16 -translate-y-1/2 rounded-sm bg-[#e6e6e6] transition-opacity duration-300" style={{ opacity: on ? 0 : 1 }} />
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Background per tier, cross-faded: dot grid on grey, a cyan wash with teal halftone, white halftone on black. */
function Grounds({ tier }: { tier: number }) {
  const fade = (on: boolean): React.CSSProperties => ({ opacity: on ? 1 : 0, transition: `opacity 900ms ${EASE}` });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0" style={{ ...fade(tier === 0), background: "radial-gradient(circle, #00000017 1px, transparent 1.2px) 0 0 / 22px 22px, linear-gradient(180deg, #f5f5f5, #ececec)" }} />
      <div className="absolute inset-0" style={fade(tier === 1)}>
        <div className="absolute inset-0" style={{ background: "radial-gradient(70% 90% at 85% 15%, #c4ffff 0%, transparent 60%), radial-gradient(60% 70% at 10% 100%, #d9ecff 0%, transparent 65%), radial-gradient(40% 40% at 55% 55%, #e9fffb 0%, transparent 70%), #f2fbfc" }} />
        <div className="absolute inset-y-0 right-0 w-3/5 [mask-image:linear-gradient(to_left,black,transparent)]">
          {tier === 1 && <Halftone color="#3f9aa8" className="opacity-30" />}
        </div>
      </div>
      <div className="absolute inset-0 bg-[#070707]" style={fade(tier === 2)}>
        <div className="absolute inset-0" style={{ background: "radial-gradient(60% 70% at 80% 30%, #12343a 0%, transparent 70%)" }} />
        <div className="absolute inset-y-0 right-0 w-2/3 [mask-image:linear-gradient(to_left,black,transparent)]">{tier === 2 && <Halftone className="opacity-40" />}</div>
      </div>
    </div>
  );
}

/** The provenance record behind the current tier, as the ledger stores it. */
function CallPanel({ call, tier, dark }: { call: SpotCall | null; tier: number; dark: boolean }) {
  const rows: [string, string][] = call
    ? [
        ["subnet", call.subnet],
        ["operation", call.operation],
        ["endpoint", call.endpoint],
        ["mode", call.source],
        ["latency", call.latency],
        ["input", call.input],
        ["output", call.output],
        ["at", call.at],
      ]
    : [["status", "no call recorded yet"]];
  return (
    <div key={tier} className="rise overflow-hidden rounded-2xl border backdrop-blur-md" style={{ borderColor: dark ? "#ffffff26" : "#00000014", background: dark ? "#ffffff0d" : "#ffffffb3" }}>
      <div className="flex items-center justify-between border-b px-4 py-2.5 font-[family-name:var(--font-land-mono)] text-[10px] tracking-[0.14em] uppercase" style={{ borderColor: dark ? "#ffffff1f" : "#0000000f", color: dark ? "#ffffff99" : "#6f6f6f" }}>
        <span>The call behind it</span>
        <span style={{ color: TEAL }}>● recorded</span>
      </div>
      <dl className="px-4 py-3 font-[family-name:var(--font-land-mono)] text-[11px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-1">
            <dt style={{ color: dark ? "#ffffff80" : "#8a8a8a" }}>{k}</dt>
            <dd className="truncate text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
