// Chamfered stat card from the earlier dashboard design.
const CUT = 18;
const chamfer = `polygon(${CUT}px 0, 100% 0, 100% calc(100% - ${CUT}px), calc(100% - ${CUT}px) 100%, 0 100%, 0 ${CUT}px)`;

export function Slant({ children, accent, index, className = "" }: { children: React.ReactNode; accent: string; index: number; className?: string }) {
  return (
    <section className="group p-px transition-transform hover:-translate-y-0.5" style={{ clipPath: chamfer, background: `linear-gradient(135deg, ${accent}, var(--line) 40%, var(--line) 70%, ${accent})` }}>
      <div className="relative h-full bg-panel" style={{ clipPath: chamfer, backgroundImage: `radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, ${accent} 12%, transparent), transparent 60%)` }}>
        <span className="absolute top-0 h-0.5 w-14 transition-all group-hover:w-24" style={{ left: CUT + 6, background: accent, boxShadow: `0 0 12px ${accent}` }} />
        <div className={`px-6 py-4 ${className}`}>{children}</div>
        <span className="absolute top-3 right-4 text-[10px] font-medium tracking-widest text-muted tabular-nums">{String(index).padStart(2, "0")}</span>
      </div>
    </section>
  );
}

const tone = (v: number) => (v >= 80 ? "var(--ok)" : v >= 60 ? "var(--accent)" : v >= 40 ? "var(--warn)" : "var(--bad)");

export function Ring({ value, label }: { value: number; label?: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 36 36" className="size-10" aria-label={label ?? `score ${value}`}>
      <circle cx="18" cy="18" r={r} fill="none" stroke="var(--line)" strokeWidth="3" />
      <circle cx="18" cy="18" r={r} fill="none" stroke={tone(value)} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 18 18)" />
      <text x="18" y="18" textAnchor="middle" dominantBaseline="central" className="fill-fg text-[10px] font-medium">
        {value}
      </text>
    </svg>
  );
}

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
    </div>
  );
}
