"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote, Panel } from "./ui";

export function WatchControls() {
  const router = useRouter();
  const [kind, setKind] = useState<"asset" | "entity" | "contract">("asset");
  const [target, setTarget] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (url: string, body?: unknown) => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      return data;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
      router.refresh();
    }
  };

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 p-4">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-9 rounded-lg border border-line bg-surface-2 px-2 text-sm" aria-label="Kind">
          <option value="asset">Asset</option>
          <option value="entity">Entity</option>
          <option value="contract">Scan id</option>
        </select>
        <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder={kind === "asset" ? "BTC" : kind === "entity" ? "Iran" : "scan_…"} className="h-9 min-w-48 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent" aria-label="Target" />
        <button
          disabled={busy || !target.trim()}
          onClick={async () => {
            if (await call("/api/v1/watch", { kind, target: target.trim() })) setTarget("");
          }}
          className="h-9 rounded-lg bg-fg px-4 text-sm font-medium text-bg disabled:opacity-60"
        >
          Add
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            const r = await call("/api/v1/watch/check");
            if (r) setMsg(`Checked ${r.checked} item(s), ${r.alerts} new alert(s).`);
          }}
          className="h-9 rounded-lg border border-line px-4 text-sm disabled:opacity-60"
        >
          {busy ? "Working…" : "Check now"}
        </button>
        {msg && <span className="text-xs text-muted">{msg}</span>}
      </div>
      {err && (
        <div className="px-4 pb-4">
          <ErrorNote>{err}</ErrorNote>
        </div>
      )}
    </Panel>
  );
}

export function RemoveWatch({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch(`/api/v1/watch?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        router.refresh();
      }}
      className="text-xs text-muted hover:text-bad"
    >
      Remove
    </button>
  );
}
