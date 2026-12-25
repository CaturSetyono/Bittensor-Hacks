"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

export function RunAllButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        await fetch("/api/v1/agents/run", { method: "POST" }).catch(() => null);
        setBusy(false);
        router.refresh();
      }}
      disabled={busy}
      className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-fg px-2.5 text-xs font-medium text-bg disabled:opacity-60"
    >
      <Icon name="refresh" className={`size-3.5 ${busy ? "animate-spin" : ""}`} />
      {busy ? "Running all…" : "Run all agents"}
    </button>
  );
}
