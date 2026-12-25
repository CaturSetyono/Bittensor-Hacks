"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SAMPLE_CONTRACT as SAMPLE } from "@/lib/security/sample";
import { ErrorNote, Panel } from "./ui";



export function ScanForm({ engine }: { engine: "bitsec" | "heuristic" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [files, setFiles] = useState<{ path: string; content: string }[]>([{ path: "Contract.sol", content: "" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    const read = await Promise.all([...list].filter((f) => f.name.endsWith(".sol")).map(async (f) => ({ path: f.name, content: await f.text() })));
    if (read.length) setFiles(read);
    else setErr("Only .sol files are accepted.");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/v1/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, files }) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      router.push(`/security/${body.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Panel
      title="New scan"
      sub={engine === "bitsec" ? "Engine: Bitsec agent (SN60). A scan can take several minutes." : "Engine: offline heuristic rules. No Bitsec worker is configured, so results are pattern checks, not a subnet audit."}
    >
      <form onSubmit={submit} className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" className="h-9 min-w-56 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent" />
          <label className="flex h-9 cursor-pointer items-center rounded-lg border border-line px-3 text-sm text-muted hover:text-fg">
            Upload .sol
            <input type="file" accept=".sol" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          </label>
          <button type="button" onClick={() => { setFiles([{ path: "Vault.sol", content: SAMPLE }]); setName("Sample vault"); }} className="h-9 rounded-lg border border-line px-3 text-sm text-muted hover:text-fg">
            Use sample
          </button>
        </div>
        {files.map((f, i) => (
          <div key={i} className="space-y-1">
            <input value={f.path} onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)))} className="h-8 w-full rounded-md border border-line bg-surface-2 px-2 font-code text-xs outline-none" aria-label="File name" />
            <textarea
              value={f.content}
              onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))}
              rows={files.length > 1 ? 6 : 14}
              spellCheck={false}
              placeholder="// paste Solidity here"
              className="w-full rounded-lg border border-line bg-surface-2 p-3 font-code text-xs leading-5 outline-none focus:border-accent"
              aria-label={`Source of ${f.path}`}
            />
          </div>
        ))}
        {err && <ErrorNote>{err}</ErrorNote>}
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">{files.length} file(s), {files.reduce((s, f) => s + f.content.length, 0).toLocaleString()} characters, limit 200 kB</span>
          <button disabled={busy} className="h-9 rounded-lg bg-fg px-4 text-sm font-medium text-bg disabled:opacity-60">
            {busy ? "Submitting…" : "Scan"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
