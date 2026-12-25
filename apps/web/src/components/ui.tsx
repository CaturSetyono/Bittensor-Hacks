import { Fragment } from "react";
import type { RiskLevel } from "@/lib/risk/score";
import type { CallRecord, Severity, Source } from "@/lib/subnets/types";
import { Icon } from "./icons";

export function Chip({ children, dot, mono = true }: { children: React.ReactNode; dot?: string; mono?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-muted ${mono ? "font-mono" : ""}`}>
      {dot && <span className={`size-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: React.ReactNode; tone?: "ok" | "bad" | "accent" | "warn"; hint?: string }) {
  const color = tone === "ok" ? "text-ok" : tone === "bad" ? "text-bad" : tone === "accent" ? "text-accent" : tone === "warn" ? "text-warn" : "";
  return (
    <div className="rounded-xl border border-line bg-panel p-3" title={hint}>
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

export function TopBar({ crumbs, children }: { crumbs: string[]; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-4 py-2">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        {crumbs.map((c, i) => (
          <Fragment key={`${c}-${i}`}>
            {i > 0 && <span className="text-muted">/</span>}
            <span className={`truncate ${i === crumbs.length - 1 ? "font-medium" : "text-muted"}`}>{c}</span>
          </Fragment>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

export function PageHead({ title, sub, crumbs, children }: { title: string; sub?: string; crumbs?: string[]; children?: React.ReactNode }) {
  return (
    <>
      <TopBar crumbs={["vibit", ...(crumbs ?? [title])]}>{children}</TopBar>
      <header className="px-4 pt-6 pb-4 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-sm text-muted">{sub}</p>}
      </header>
    </>
  );
}

export function Panel({ title, sub, children, className = "", actions }: { title?: string; sub?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {title && (
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export const Body = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`space-y-4 px-4 pb-10 sm:px-6 ${className}`}>{children}</div>;

export function SourceBadge({ source, title }: { source: Source; title?: string }) {
  return (
    <span title={title ?? (source === "live" ? "Real subnet call" : "Recorded or generated data, not a live call")} className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${source === "live" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
      {source}
    </span>
  );
}

const SEV: Record<Severity, string> = {
  critical: "bg-bad text-white",
  high: "bg-bad-soft text-bad",
  medium: "bg-warn-soft text-warn",
  low: "bg-accent-soft text-accent",
  info: "bg-surface text-muted",
};

export const SeverityPill = ({ severity }: { severity: Severity }) => <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium capitalize ${SEV[severity]}`}>{severity}</span>;

export function RiskPill({ level }: { level: RiskLevel }) {
  const cls = level === "high" ? "bg-bad-soft text-bad" : level === "elevated" ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok";
  return <span className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>{level} risk</span>;
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad">
      <Icon name="alert" className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-8 text-center text-sm text-muted">{children}</p>;

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export function money(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const shortHash = (h: string | null) => (h ? `${h.replace("sha256:", "").slice(0, 10)}…` : "—");

export const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

/** One line per subnet call, linking to its provenance record. */
export function CallList({ calls }: { calls: CallRecord[] }) {
  if (!calls.length) return null;
  return (
    <ul className="divide-y divide-line text-xs">
      {calls.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <SourceBadge source={c.source} />
          <span className="font-medium">
            SN{c.netuid} · {c.subnet}
          </span>
          <span className="font-mono text-muted">{c.operation}</span>
          <span className={c.status === "ok" ? "text-ok" : "text-bad"}>{c.status}</span>
          <span className="text-muted tabular-nums">{c.latencyMs} ms</span>
          <a href={`/ledger#${c.id}`} className="ml-auto font-mono text-muted underline-offset-2 hover:text-fg hover:underline">
            {c.id}
          </a>
        </li>
      ))}
    </ul>
  );
}
