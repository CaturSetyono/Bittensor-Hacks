"use client";

import { useState } from "react";
import { Icon } from "./icons";

export function WatchButton({ kind, target }: { kind: "asset" | "contract" | "entity"; target: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const add = async () => {
    setState("busy");
    const r = await fetch("/api/v1/watch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, target }) }).catch(() => null);
    setState(r?.ok ? "done" : "error");
  };
  return (
    <button onClick={add} disabled={state === "busy" || state === "done"} className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-fg disabled:opacity-70">
      <Icon name={state === "done" ? "check" : "eye"} className="size-3.5" />
      {state === "done" ? "Watching" : state === "error" ? "Retry watch" : "Watch"}
    </button>
  );
}
