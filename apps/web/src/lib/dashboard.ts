// Everything the dashboard shows, computed in one place so the page stays a pure render.
import { AGENTS, ensureFresh, type AgentDef, type AgentRun } from "./agents";
import { dailyStats } from "./health";
import { securityScore } from "./risk/score";
import { ASSETS, assetView, macroEvents } from "./service";
import { store } from "./store";
import { isLive, SUBNET_LIST } from "./subnets/registry";

export type AgentRow = {
  def: AgentDef;
  run: AgentRun | null;
  /** 100 when every decision is ok; warn costs half a decision, bad a whole one. */
  health: number;
  flagged: number;
  status: "clear" | "flagged" | "alert" | "not run";
  top: AgentRun["decisions"][number] | null;
};

const ORDER = ["bad", "warn", "neutral", "ok"] as const;

export async function dashboardData() {
  const [runs, views, macro, stats, alerts, scans, watch, calls] = await Promise.all([
    ensureFresh(),
    Promise.all(ASSETS.map((a) => assetView(a, "24h"))),
    macroEvents(5),
    dailyStats(),
    store.alerts(8),
    store.scans(5),
    store.watchlist(),
    store.calls({ limit: 2000 }),
  ]);
  const now = Date.now();
  const since = now - 24 * 3_600_000;
  const today = calls.filter((c) => Date.parse(c.startedAt) >= since);

  const agents: AgentRow[] = AGENTS.map((def) => {
    const run = runs[def.id] ?? null;
    const d = run?.decisions ?? [];
    const bad = d.filter((x) => x.tone === "bad").length;
    const warn = d.filter((x) => x.tone === "warn").length;
    const health = d.length ? Math.round(100 - ((bad + warn * 0.5) / d.length) * 100) : 0;
    const top = [...d].sort((a, b) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone))[0] ?? null;
    return { def, run, health, flagged: bad + warn, status: !run ? "not run" : bad ? "alert" : warn ? "flagged" : "clear", top };
  });

  const signals = views.map((v) => ({ asset: v.asset, score: v.signal.score }));
  const avgSignal = Math.round(signals.reduce((s, x) => s + x.score, 0) / (signals.length || 1));
  const done = scans.filter((s) => s.status === "done");
  const secScores = done.map((s) => ({ scan: s, score: securityScore(s.findings).score }));
  const lastRun = Object.values(runs).reduce<string | null>((m, r) => (r && (!m || r.at > m) ? r.at : m), null);

  return {
    now,
    agents,
    flagged: agents.reduce((n, a) => n + a.flagged, 0),
    lastRun,
    views,
    signals,
    avgSignal,
    macro,
    stats,
    callsLive: today.filter((c) => c.source === "live").length,
    callsMock: today.filter((c) => c.source === "mock").length,
    subnetsLive: SUBNET_LIST.filter((s) => isLive(s.id)).length,
    alerts,
    scans,
    watch,
    security: secScores.length ? { avg: Math.round(secScores.reduce((s, x) => s + x.score, 0) / secScores.length), worst: secScores.sort((a, b) => a.score - b.score)[0], count: secScores.length } : null,
  };
}
