"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AsciiMascot, loadGrid } from "./ascii-mascot";

const COLS = 78;
const cornerBase = "absolute size-2";
const mascot = (id: string) => `/mascots/${id === "vibit" ? "agent" : id}.webp`;

export type LandingAgent = { id: string; name: string; role: string; subnets: string[] };

/** Agent picker with the animated ASCII mascot, from the earlier landing design. */
export function LandingAgents({ agents, dark = false }: { agents: LandingAgent[]; dark?: boolean }) {
  const ink = dark ? "text-white" : "text-[#111]";
  const [idx, setIdx] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = agents[idx];

  useEffect(() => {
    agents.forEach((a) => loadGrid(mascot(a.id), COLS).catch(() => {}));
  }, [agents]);

  const go = (n: number, focus = false) => {
    const next = (n + agents.length) % agents.length;
    setIdx(next);
    if (focus) refs.current[next]?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      go(idx + 1, true);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      go(idx - 1, true);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <Link href={`/agents/${current.id}`} aria-label={`Open agent ${current.name}`} className="relative block">
        <AsciiMascot src={mascot(current.id)} cols={COLS} className={`text-[7px] sm:text-[8px] lg:text-[9px] ${ink}`} />
        <div aria-hidden className={`pointer-events-none absolute inset-0 ${dark ? "bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_2px,rgba(0,0,0,0.35)_2px,rgba(0,0,0,0.35)_3px)]" : "bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_2px,rgba(237,237,237,0.35)_2px,rgba(237,237,237,0.35)_3px)]"}`} />
      </Link>

      <div role="radiogroup" aria-label="Choose an agent" onKeyDown={onKey} className={`mt-6 flex flex-wrap justify-center gap-1 border border-dashed p-1.5 ${dark ? "border-white/25 bg-white/5" : "border-[#111]/30 bg-white/40"}`}>
        {agents.map((a, i) => {
          const sel = i === idx;
          return (
            <button
              key={a.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="radio"
              aria-checked={sel}
              tabIndex={sel ? 0 : -1}
              onClick={() => go(i)}
              className={`group relative flex w-[68px] flex-col items-center px-1 pt-1.5 pb-2 outline-none transition ${dark ? (sel ? "bg-white/15" : "hover:bg-white/10") : sel ? "bg-white" : "hover:bg-white/60"}`}
            >
              {sel && (
                <>
                  <span className={`${cornerBase} ${dark ? "border-white" : "border-[#111]"} top-0 left-0 border-t-2 border-l-2`} />
                  <span className={`${cornerBase} ${dark ? "border-white" : "border-[#111]"} top-0 right-0 border-t-2 border-r-2`} />
                  <span className={`${cornerBase} ${dark ? "border-white" : "border-[#111]"} bottom-0 left-0 border-b-2 border-l-2`} />
                  <span className={`${cornerBase} ${dark ? "border-white" : "border-[#111]"} right-0 bottom-0 border-r-2 border-b-2`} />
                </>
              )}
              <span className={`self-start pl-1 text-[9px] tabular-nums ${sel ? ink : "text-[#999]"}`}>{String(i + 1).padStart(2, "0")}</span>
              <Image src={mascot(a.id)} alt="" width={34} height={34} className={`transition duration-200 ${sel ? "-translate-y-0.5 scale-110" : "opacity-55 grayscale group-hover:opacity-100 group-hover:grayscale-0"}`} />
              <span className={`mt-1 text-[10px] ${sel ? ink : "text-[#888]"}`}>{a.name}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex w-full max-w-md items-center gap-2 text-xs">
        <button onClick={() => go(idx - 1)} className={`grid size-7 shrink-0 place-items-center border ${dark ? "border-white/30 hover:bg-white/10" : "border-[#111]/30 hover:bg-white"}`} aria-label="Previous agent">
          ‹
        </button>
        <div className={`min-w-0 flex-1 truncate border px-3 py-1.5 ${dark ? "border-white/15 bg-white/5" : "border-[#111]/15 bg-white/50"}`} aria-live="polite">
          <span className="text-[#999]">&gt; </span>
          <span className={ink}>{current.name}</span>
          <span className="text-[#777]">
            {" "}
            · {current.role.toLowerCase()} · {current.subnets.join(" + ")}
          </span>
          <span className={`caret ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 ${dark ? "bg-white" : "bg-[#111]"}`} />
        </div>
        <button onClick={() => go(idx + 1)} className={`grid size-7 shrink-0 place-items-center border ${dark ? "border-white/30 hover:bg-white/10" : "border-[#111]/30 hover:bg-white"}`} aria-label="Next agent">
          ›
        </button>
      </div>
    </div>
  );
}
