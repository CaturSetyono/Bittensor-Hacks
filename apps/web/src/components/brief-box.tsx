"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

/** Lookup box from the earlier dashboard, now opening a Risk Brief for an asset, a scan id or an entity. */
export function BriefBox({ suggestions }: { suggestions: string[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const go = (t: string) => t.trim() && router.push(`/brief/${encodeURIComponent(t.trim())}`);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go(q);
      }}
      className="rounded-xl border border-line bg-surface-2 p-4"
    >
      <div className="flex items-center gap-2 text-sm text-muted">
        <Icon name="shield" className="size-4" /> Check an asset, a contract or a counterparty before you act
      </div>
      <div className="mt-3 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="BTC, scan_…, Iran" className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 text-sm outline-none placeholder:text-muted focus:border-accent" aria-label="Risk Brief target" />
        <button className="h-10 rounded-lg bg-fg px-4 text-sm font-medium text-bg hover:brightness-110">Open brief</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => go(s)} className="rounded-md border border-line bg-panel px-2 py-0.5 font-mono text-[11px] text-muted hover:text-fg">
            {s}
          </button>
        ))}
      </div>
    </form>
  );
}
