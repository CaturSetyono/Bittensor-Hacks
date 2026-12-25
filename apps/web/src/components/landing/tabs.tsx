"use client";

import { useState } from "react";

export type TabItem = { key: string; label: string; content: React.ReactNode };

/** Pill tabs used by the landing sections. Content is rendered on the server and passed in. */
export function Tabs({ items, dark = false, className = "" }: { items: TabItem[]; dark?: boolean; className?: string }) {
  const [active, setActive] = useState(items[0]?.key);
  const current = items.find((i) => i.key === active) ?? items[0];
  return (
    <div className={className}>
      <div role="tablist" className={`inline-flex gap-1 rounded-full border p-1 ${dark ? "border-white/15 bg-white/5" : "border-black/10 bg-white"}`}>
        {items.map((i) => {
          const on = i.key === current?.key;
          return (
            <button
              key={i.key}
              role="tab"
              aria-selected={on}
              onClick={() => setActive(i.key)}
              className={`rounded-full px-4 py-1.5 font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.12em] uppercase transition ${on ? (dark ? "bg-white text-black" : "bg-black text-white") : dark ? "text-white/60 hover:text-white" : "text-black/60 hover:text-black"}`}
            >
              {i.label}
            </button>
          );
        })}
      </div>
      <div key={current?.key} role="tabpanel" className="rise mt-6">
        {current?.content}
      </div>
    </div>
  );
}
