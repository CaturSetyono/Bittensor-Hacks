"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "./icons";
import { PixelText } from "./pixel-text";

const nav: { href: string; label: string; icon: IconName; group: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: "grid", group: "Overview" },
  { href: "/agents", label: "Agents", icon: "network", group: "Overview" },
  { href: "/predict", label: "Predict", icon: "chart", group: "Market predictions" },
  { href: "/events", label: "Events", icon: "calendar", group: "Market predictions" },
  { href: "/market", label: "Subnet market", icon: "swap", group: "Market predictions" },
  { href: "/studio", label: "Studio", icon: "terminal", group: "Market predictions" },
  { href: "/security", label: "Contract scans", icon: "shield", group: "Security intelligence" },
  { href: "/governance", label: "Subnet governance", icon: "alert", group: "Security intelligence" },
  { href: "/brief", label: "Risk Brief", icon: "doc", group: "Combined" },
  { href: "/watchlist", label: "Watchlist", icon: "eye", group: "Combined" },
  { href: "/ledger", label: "Provenance", icon: "ledger", group: "Evidence" },
  { href: "/subnets", label: "Subnets", icon: "cpu", group: "Evidence" },
  { href: "/mcp", label: "MCP & API", icon: "terminal", group: "For agents" },
];

export function Sidebar({ mode, live }: { mode: "mock" | "live"; live: string[] }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const groups = [...new Set(nav.map((n) => n.group))];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = q.trim();
    if (!t) return;
    setOpen(false);
    router.push(`/brief/${encodeURIComponent(t)}`);
  };

  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-panel px-4 lg:hidden">
        <Brand />
        <button onClick={() => setOpen(!open)} className="grid size-9 place-items-center rounded-lg hover:bg-surface" aria-label="Toggle navigation" aria-expanded={open}>
          <Icon name={open ? "x" : "menu"} />
        </button>
      </div>

      <aside className={`${open ? "flex" : "hidden"} max-h-[calc(100dvh-3rem)] w-full shrink-0 flex-col overflow-y-auto border-r border-line bg-panel lg:flex lg:max-h-none lg:w-64`}>
        <div className="hidden h-14 items-center justify-center border-b border-line px-4 lg:flex">
          <Brand />
        </div>

        <form onSubmit={submit} className="p-3">
          <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 focus-within:border-accent">
            <Icon name="search" className="size-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Brief: BTC, Iran, scan_…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" aria-label="Open a risk brief" />
            <kbd className="rounded border border-line px-1 font-mono text-[10px] text-muted">↵</kbd>
          </label>
        </form>

        <nav className="space-y-4 px-3">
          {groups.map((g) => (
            <div key={g}>
              <div className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase">{g}</div>
              {nav
                .filter((n) => n.group === g)
                .map((n) => {
                  const active = path === n.href || path.startsWith(`${n.href}/`);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${active ? "bg-surface font-medium" : "text-muted hover:bg-surface-2 hover:text-fg"}`}
                    >
                      <Icon name={n.icon} className="size-4" />
                      {n.label}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>

        <div className="mt-auto space-y-1.5 border-t border-line p-4 text-[11px] text-muted">
          <div className="flex justify-between">
            <span>network</span>
            <span className="text-fg">Bittensor</span>
          </div>
          <div className="flex justify-between">
            <span>data</span>
            <span className={mode === "live" ? "text-ok" : "text-warn"}>{mode === "live" ? `live · ${live.length} subnet${live.length === 1 ? "" : "s"}` : "mock"}</span>
          </div>
        </div>
      </aside>
    </>
  );
}

function Brand() {
  return (
    <Link href="/" aria-label="vibit home" className="block text-fg">
      <PixelText text="VIBIT" className="h-5 w-auto" />
    </Link>
  );
}
