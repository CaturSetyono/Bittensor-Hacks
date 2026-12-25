"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AgentDef, AgentRun } from "@/lib/agents";
import type { CallRecord } from "@/lib/subnets/types";
import { AgentAvatar } from "./agent-canvas";
import { Icon } from "./icons";
import { CallList, ErrorNote } from "./ui";

const tone = { ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", neutral: "bg-surface text-muted" } as const;

export function AgentInspector({ agent, run, history, calls }: { agent: AgentDef; run: AgentRun | null; history: AgentRun[]; calls: CallRecord[] }) {
  const [tab, setTab] = useState<"detail" | "api">("detail");
  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col border-t border-line bg-panel xl:w-[420px] xl:border-t-0 xl:border-l">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <AgentAvatar id={agent.id} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-sm font-semibold">{agent.name}</div>
          <div className="mt-0.5 truncate text-xs text-muted">{agent.role}</div>
        </div>
        <RunButton id={agent.id} />
      </div>

      <div className="flex gap-1 border-b border-line px-4" role="tablist">
        {(["detail", "api"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-2 py-2.5 text-sm transition-colors ${tab === t ? "border-fg font-medium" : "border-transparent text-muted hover:text-fg"}`}
          >
            {t === "detail" ? "Details" : "For agents"}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">{tab === "detail" ? <Detail agent={agent} run={run} history={history} calls={calls} /> : <ApiView agent={agent} />}</div>
    </aside>
  );
}

function RunButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async () => {
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/v1/agents/${id}/run`, { method: "POST" }).catch(() => null);
    if (!r?.ok) setErr((await r?.json().catch(() => null))?.error ?? "Run failed");
    setBusy(false);
    router.refresh();
  };
  return (
    <button onClick={run} disabled={busy} title={err || undefined} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium disabled:opacity-60 ${err ? "border-bad text-bad" : "border-line hover:bg-surface"}`}>
      <Icon name="refresh" className={`size-3.5 ${busy ? "animate-spin" : ""}`} />
      {busy ? "Running…" : err ? "Retry" : "Run now"}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Detail({ agent, run, history, calls }: { agent: AgentDef; run: AgentRun | null; history: AgentRun[]; calls: CallRecord[] }) {
  return (
    <>
      <p className="text-sm leading-relaxed">{agent.description}</p>
      <div className="flex flex-wrap gap-1.5">
        {agent.subnets.map((s) => (
          <span key={s} className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">
            {s}
          </span>
        ))}
        {agent.watches.map((w) => (
          <span key={w} className="rounded-md bg-surface px-1.5 py-0.5 text-[10px] text-muted">
            {w}
          </span>
        ))}
      </div>

      {run?.error && <ErrorNote>{run.error}</ErrorNote>}

      <Section title={run ? `Latest run · ${run.at.slice(0, 16).replace("T", " ")} UTC` : "Latest run"}>
        {run ? (
          <>
            <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-sm leading-relaxed">
              {run.summary}
              {agent.id === "vibit" && <span className="mt-1 block text-[10px] text-muted">{run.summarySource === "chutes" ? "Written by an LLM on Chutes (SN64) from the flagged decisions." : "Template text (mock mode or Chutes unavailable)."}</span>}
            </p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {run.decisions.map((d, i) => (
                <li key={i} className="px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    {d.href ? (
                      <Link href={d.href} className="truncate text-[13px] font-medium hover:underline">
                        {d.target}
                      </Link>
                    ) : (
                      <span className="truncate text-[13px] font-medium">{d.target}</span>
                    )}
                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${tone[d.tone]}`}>{d.action}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted">{d.reason}</div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted">Not run yet. Press Run now.</p>
        )}
      </Section>

      <Section title="Rules">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {agent.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </Section>

      {calls.length > 0 && (
        <Section title={`Subnet calls in the latest run (${calls.length})`}>
          <div className="-mx-4">
            <CallList calls={calls} />
          </div>
        </Section>
      )}

      <Section title="History">
        <ul className="space-y-2">
          {history.length === 0 && <li className="text-sm text-muted">No runs yet.</li>}
          {history.map((h) => {
            const flagged = h.decisions.filter((d) => d.tone === "bad" || d.tone === "warn").length;
            return (
              <li key={h.id} className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0 text-muted">{h.summary}</span>
                <span className="shrink-0 text-right font-mono text-[10px] text-muted">
                  {h.at.slice(5, 16).replace("T", " ")}
                  <br />
                  {flagged} flagged
                </span>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

function ApiView({ agent }: { agent: AgentDef }) {
  const [copied, setCopied] = useState("");
  const blocks = [
    { id: "get", title: `GET /api/v1/agents/${agent.id}`, body: `curl $VIBIT/api/v1/agents/${agent.id}` },
    { id: "run", title: `POST /api/v1/agents/${agent.id}/run`, body: `curl -X POST $VIBIT/api/v1/agents/${agent.id}/run` },
    { id: "mcp", title: "MCP", body: `run_agent({ "id": "${agent.id}" })` },
    { id: "sdk", title: "SDK (@vibit/sdk)", body: `const run = await vibit.runAgent("${agent.id}")\nfor (const d of run.decisions) if (d.tone === "bad") alert(d)` },
  ];
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(""), 1200);
    } catch {
      setCopied("");
    }
  };
  return (
    <>
      <p className="text-sm text-muted">Other agents can read this agent&apos;s decisions or trigger a run through the REST API or the MCP server. Every run links to the subnet calls behind it.</p>
      {blocks.map((b) => (
        <Section key={b.id} title={b.title}>
          <div className="relative">
            <pre className="overflow-x-auto rounded-xl bg-fg p-3 pr-10 font-code text-[11px] leading-relaxed text-bg">{b.body}</pre>
            <button onClick={() => copy(b.id, b.body)} className="absolute top-2 right-2 grid size-7 place-items-center rounded-md bg-bg/15 text-bg hover:bg-bg/25" aria-label={`Copy ${b.title}`}>
              <Icon name={copied === b.id ? "check" : "copy"} className="size-3.5" />
            </button>
          </div>
        </Section>
      ))}
    </>
  );
}
