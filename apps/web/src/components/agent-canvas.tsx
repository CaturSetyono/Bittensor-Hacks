"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AgentDef, AgentRun } from "@/lib/agents";
import type { SubnetMeta } from "@/lib/subnets/types";
import { Icon } from "./icons";

// Top to bottom: subnets (data) → specialist agents → their latest decisions → the coordinator's briefing.
const NODE_W = 248;
const STEP = 268;
const PAD = 56;
const SUB_Y = 40;
const SUB_H = 56;
const AGENT_Y = 170;
const AGENT_H = 112;
const ACT_Y = 318;
const ACT_H = 58;
const ACT_STEP = 70;
const HUB_Y = 520;
const HUB_W = 340;
const HUB_H = 112;
const H = 680;
const MIN = 0.3;
const MAX = 2.5;

export const mascotSrc = (id: string) => `/mascots/${id === "vibit" ? "agent" : id}.webp`;
const tone = { ok: "text-ok", warn: "text-warn", bad: "text-bad", neutral: "text-muted" } as const;
const dot = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", neutral: "bg-edge" } as const;
const ORDER = ["bad", "warn", "neutral", "ok"] as const;

export function AgentAvatar({ id, size = 34 }: { id: string; size?: number }) {
  return <Image src={mascotSrc(id)} alt="" width={size} height={size} className="shrink-0 object-contain drop-shadow-sm" />;
}

export function AgentCanvas({ agents, runs, subnets, selected }: { agents: AgentDef[]; runs: Partial<Record<string, AgentRun>>; subnets: SubnetMeta[]; selected: string }) {
  const hub = agents.find((a) => a.id === "vibit")!;
  const kids = agents.filter((a) => a.id !== "vibit");
  const W = PAD * 2 + (kids.length - 1) * STEP + NODE_W;
  const CX = W / 2;
  const left = (i: number) => PAD + i * STEP;
  const mid = (i: number) => left(i) + NODE_W / 2;
  const subW = Math.min(196, (W - PAD * 2 - (subnets.length - 1) * 16) / subnets.length);
  const subLeft = (j: number) => PAD + j * (subW + (W - PAD * 2 - subnets.length * subW) / Math.max(1, subnets.length - 1));
  const subMid = (id: string) => subLeft(subnets.findIndex((s) => s.id === id)) + subW / 2;
  const top2 = (id: string) => [...(runs[id]?.decisions ?? [])].sort((a, b) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone)).slice(0, 2);
  const busY = HUB_Y - 40;

  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const manual = useRef(false);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [full, setFull] = useState(false);
  const [grabbing, setGrabbing] = useState(false);

  const fitView = (el: HTMLElement) => {
    const s = Math.min(1, Math.max(MIN, Math.min((el.clientWidth - 32) / W, (el.clientHeight - 32) / H)));
    return { s, x: (el.clientWidth - W * s) / 2, y: 16 };
  };
  const fit = () => {
    manual.current = false;
    if (box.current) setView(fitView(box.current));
  };
  const zoom = (factor: number) => {
    const el = box.current;
    if (!el) return;
    manual.current = true;
    const px = el.clientWidth / 2;
    const py = el.clientHeight / 2;
    setView((v) => {
      const s = Math.min(MAX, Math.max(MIN, v.s * factor));
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!manual.current) setView(fitView(el));
    });
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      manual.current = true;
      if (e.ctrlKey || e.metaKey || mouseWheel) {
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
        setView((v) => {
          const s = Math.min(MAX, Math.max(MIN, v.s * factor));
          const k = s / v.s;
          const px = e.clientX - r.left;
          const py = e.clientY - r.top;
          return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
        });
      } else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    const onFull = () => setFull(document.fullscreenElement === wrap.current);
    el.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
      document.removeEventListener("fullscreenchange", onFull);
    };
    // W is fixed by the agent count; refit only when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W]);

  const toggleFull = () => {
    manual.current = false;
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.current?.requestFullscreen();
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    setGrabbing(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    manual.current = true;
    setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
  };
  const onPointerUp = () => {
    drag.current = null;
    setGrabbing(false);
  };

  const hubRun = runs.vibit;
  return (
    <div ref={wrap} className="relative min-h-[460px] min-w-0 flex-1 bg-bg">
      <div
        ref={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`dotted absolute inset-0 touch-none overflow-hidden select-none ${grabbing ? "cursor-grabbing" : "cursor-grab"}`}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${16 * view.s}px ${16 * view.s}px` }}
      >
        <div style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, transformOrigin: "0 0" }} className="relative">
          <svg width={W} height={H} className="absolute inset-0 text-edge" aria-hidden>
            <g fill="none" strokeWidth={1.5}>
              {kids.map((a, i) =>
                a.subnets.map((sid) => {
                  const x1 = subMid(sid);
                  const x2 = mid(i);
                  const y1 = SUB_Y + SUB_H;
                  const on = selected === a.id;
                  return <path key={a.id + sid} d={`M${x1} ${y1}C${x1} ${y1 + 50},${x2} ${AGENT_Y - 50},${x2} ${AGENT_Y}`} stroke={on ? "var(--accent)" : "currentColor"} strokeDasharray={on ? undefined : "4 4"} opacity={on ? 1 : 0.8} />;
                }),
              )}
              {hub.subnets.map((sid) => {
                const x = subMid(sid);
                return <path key={`hub-${sid}`} d={`M${x} ${SUB_Y + SUB_H}V${busY - 20}`} stroke={selected === "vibit" ? "var(--accent)" : "currentColor"} strokeDasharray="4 4" opacity={0.5} />;
              })}
              <g stroke="currentColor">
                {kids.map((a, i) => {
                  const n = top2(a.id).length;
                  const bottom = n ? ACT_Y + (n - 1) * ACT_STEP + ACT_H : AGENT_Y + AGENT_H;
                  return <path key={a.id} d={`M${mid(i)} ${AGENT_Y + AGENT_H}V${n ? ACT_Y : bottom}${n > 1 ? `M${mid(i)} ${ACT_Y + ACT_H}V${ACT_Y + ACT_STEP}` : ""}M${mid(i)} ${bottom}V${busY}`} />;
                })}
                <path d={`M${mid(0)} ${busY}H${mid(kids.length - 1)}M${CX} ${busY}V${HUB_Y}`} />
              </g>
            </g>
          </svg>

          {subnets.map((s, j) => (
            <Link key={s.id} href="/subnets" className="absolute flex items-center gap-2 rounded-lg border border-line bg-panel px-3 shadow-sm hover:border-accent" style={{ left: subLeft(j), top: SUB_Y, width: subW, height: SUB_H }}>
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-surface font-mono text-[10px] font-semibold">{s.netuid}</span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold">{s.name}</span>
                <span className="block truncate text-[10px] text-muted capitalize">{s.sector}</span>
              </span>
            </Link>
          ))}

          {kids.map((a, i) => (
            <AgentNode key={a.id} agent={a} run={runs[a.id]} x={left(i)} y={AGENT_Y} w={NODE_W} h={AGENT_H} selected={selected === a.id} />
          ))}

          {kids.map((a, i) =>
            top2(a.id).map((d, k) => (
              <Link
                key={`${a.id}-${k}`}
                href={d.href ?? `/agents/${a.id}`}
                className="group absolute flex items-center gap-2.5 rounded-lg border border-line bg-panel px-3 shadow-sm transition hover:border-accent hover:shadow-md"
                style={{ left: left(i), top: ACT_Y + k * ACT_STEP, width: NODE_W, height: ACT_H }}
              >
                <span className={`size-2 shrink-0 rounded-full ${dot[d.tone]}`} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium group-hover:text-accent">
                    <span className={tone[d.tone]}>{d.action}</span> · {d.target}
                  </span>
                  <span className="block truncate text-[10px] text-muted">{d.reason}</span>
                </span>
              </Link>
            )),
          )}

          <Link
            href="/agents/vibit"
            aria-current={selected === "vibit" ? "page" : undefined}
            className={`absolute rounded-xl border bg-panel p-3 text-left shadow-sm transition hover:shadow-md ${selected === "vibit" ? "border-accent ring-2 ring-accent/25" : "border-line"}`}
            style={{ left: CX - HUB_W / 2, top: HUB_Y, width: HUB_W, height: HUB_H }}
          >
            <div className="flex items-center gap-2.5">
              <AgentAvatar id="vibit" size={36} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">vibit · {hub.role}</div>
                <div className="truncate font-mono text-[11px] text-muted">{hubRun ? `briefing ${hubRun.at.slice(11, 16)} UTC · ${hubRun.summarySource}` : "not run yet"}</div>
              </div>
            </div>
            <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-muted">{hubRun?.summary ?? hub.description}</p>
          </Link>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3">
        <div className="pointer-events-auto rounded-lg border border-line bg-panel/90 px-3 py-2 text-[11px] text-muted backdrop-blur">
          <span className="flex items-center gap-2">
            <span className="w-5 border-t border-dashed border-edge" /> subnet feeds · latest decisions per agent · scroll to zoom, drag to pan
          </span>
        </div>
        <div className="pointer-events-auto flex items-center rounded-lg border border-line bg-panel shadow-sm">
          <button onClick={() => zoom(1 / 1.2)} className="grid size-8 place-items-center hover:bg-surface" aria-label="Zoom out">
            <Icon name="minus" className="size-4" />
          </button>
          <span className="w-12 text-center font-mono text-[11px] tabular-nums">{Math.round(view.s * 100)}%</span>
          <button onClick={() => zoom(1.2)} className="grid size-8 place-items-center hover:bg-surface" aria-label="Zoom in">
            <Icon name="plus" className="size-4" />
          </button>
          <button onClick={fit} className="grid size-8 place-items-center border-l border-line hover:bg-surface" aria-label="Fit to screen">
            <Icon name="fit" className="size-4" />
          </button>
          <button onClick={toggleFull} className="grid size-8 place-items-center border-l border-line hover:bg-surface" aria-label={full ? "Exit fullscreen" : "Fullscreen"}>
            <Icon name={full ? "shrink" : "expand"} className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function AgentNode({ agent, run, x, y, w, h, selected }: { agent: AgentDef; run?: AgentRun; x: number; y: number; w: number; h: number; selected: boolean }) {
  const flagged = run?.decisions.filter((d) => d.tone === "bad" || d.tone === "warn").length ?? 0;
  const bad = run?.decisions.some((d) => d.tone === "bad");
  return (
    <Link
      href={`/agents/${agent.id}`}
      aria-current={selected ? "page" : undefined}
      className={`absolute flex flex-col justify-between rounded-xl border bg-panel p-3 text-left shadow-sm transition hover:shadow-md ${selected ? "border-accent ring-2 ring-accent/25" : "border-line"}`}
      style={{ left: x, top: y, width: w, height: h }}
    >
      <div className="flex items-start gap-2.5">
        <AgentAvatar id={agent.id} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-[13px] font-medium">{agent.name}</div>
          <div className="truncate text-[11px] text-muted">{agent.role}</div>
        </div>
        <span className="grid size-6 place-items-center rounded-md border border-line" title={run?.error ?? undefined}>
          <span className={`size-2 rounded-full ${run?.error ? "bg-bad" : bad ? "bg-bad" : flagged ? "bg-warn" : run ? "bg-ok" : "bg-edge"}`} />
        </span>
      </div>
      <div className="flex gap-1 font-mono text-[10px] whitespace-nowrap text-muted">
        <span className="rounded border border-line px-1.5 py-0.5">{run ? `${run.decisions.length} checked` : "not run"}</span>
        <span className={`rounded border border-line px-1.5 py-0.5 ${flagged ? "text-warn" : ""}`}>{flagged} flagged</span>
        <span className="rounded border border-line px-1.5 py-0.5">{run ? `${run.at.slice(11, 16)} UTC` : "—"}</span>
      </div>
    </Link>
  );
}
