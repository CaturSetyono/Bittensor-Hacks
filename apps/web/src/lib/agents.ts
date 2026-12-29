// vibit agents: small autonomous agents that turn subnet outputs into decisions. Each run reads data through the
// service layer (so every subnet call is recorded), applies the agent's written rules, and stores an AgentRun.
// The rules are deterministic; only the coordinator's summary uses an LLM (Chutes, with a template fallback).
import { dependencyGovernance } from "./market/view";
import { securityScore, isConflict } from "./risk/score";
import { SAMPLE_CONTRACT } from "./security/sample";
import { createScan, refreshScan } from "./security/scan";
import { assetView, eventsView, positionView, type Asset } from "./service";
import { newId, store, type AgentDecision, type AgentRun } from "./store";
import { complete } from "./subnets/chutes";
import type { SubnetId } from "./subnets/types";

export type { AgentDecision, AgentRun };

export type AgentId = "vibit" | "atlas" | "nimbus" | "lumen" | "quill";

export type AgentDef = {
  id: AgentId;
  name: string;
  role: string;
  sector: "market" | "security" | "events" | "coordination";
  subnets: SubnetId[];
  description: string;
  /** The rules the agent applies, in plain language. Shown in the UI and returned by the API. */
  rules: string[];
  watches: string[];
};

const MARKET: Asset[] = ["BTC", "ETH", "SOL"];
/** Sample positions the guardian watches. Entries are set relative to the current price, as if opened earlier. */
const POSITIONS: { asset: Asset; side: "long" | "short"; leverage: number; size: number; entryMove: number }[] = [
  { asset: "BTC", side: "long", leverage: 10, size: 1000, entryMove: 0.01 },
  { asset: "ETH", side: "short", leverage: 5, size: 1000, entryMove: -0.01 },
  { asset: "SOL", side: "long", leverage: 20, size: 500, entryMove: 0 },
];
const ENTITIES = ["Iran", "Russia", "United States", "China"];

export const AGENTS: AgentDef[] = [
  {
    id: "vibit",
    name: "vibit",
    role: "Coordinator",
    sector: "coordination",
    subnets: ["chutes"],
    description: "Reads the latest decision of every other agent and writes one briefing with the items that need attention.",
    rules: ["Collect the latest run of each agent.", "List every decision marked warn or bad, most severe first.", "Summarise in under 120 words with Chutes (SN64), from those facts only."],
    watches: ["atlas", "nimbus", "lumen", "quill"],
  },
  {
    id: "atlas",
    name: "atlas",
    role: "Market Forecaster",
    sector: "market",
    subnets: ["synth", "vanta", "numinous"],
    description: "Sets a risk stance per asset from the Synth forecast, Vanta miner positioning and Numinous event pressure.",
    rules: ["Risk-off when the combined signal is −30 or lower, or forecast volatility is above 120%.", "Risk-on when the signal is +30 or higher and volatility is at most 100%.", "Otherwise neutral."],
    watches: MARKET,
  },
  {
    id: "nimbus",
    name: "nimbus",
    role: "Position Guardian",
    sector: "market",
    subnets: ["synth"],
    description: "Watches leveraged sample positions and estimates the chance of liquidation within 24 hours from the Synth fan.",
    rules: ["Close when the liquidation probability is 40% or more.", "Reduce when it is 15% or more.", "Watch when it is 5% or more, otherwise hold."],
    watches: POSITIONS.map((p) => `${p.asset} ${p.side} ${p.leverage}x`),
  },
  {
    id: "lumen",
    name: "lumen",
    role: "Event Analyst",
    sector: "events",
    subnets: ["numinous"],
    description: "Tracks what Numinous miners forecast for a list of countries and flags likely conflict-type events.",
    rules: ["Alert when a conflict-type event for the entity is 50% likely or more.", "Monitor at 20% or more.", "Otherwise quiet."],
    watches: ENTITIES,
  },
  {
    id: "quill",
    name: "quill",
    role: "Security Auditor",
    sector: "security",
    subnets: ["bitsec", "chutes"],
    description: "Reviews recent contract scans, and the governance of the subnets vibit runs on, and gives each a verdict.",
    rules: [
      "Block a contract when its security score is below 30; caution below 60, or while a scan is still running; pass otherwise. On its first run, with no scans yet, it scans the bundled sample vault.",
      "For each subnet vibit depends on (SN6, SN8, SN50, SN60, SN64): block when its governance score is below 50 (takeover possible, owner dumping), caution below 75, pass otherwise. Governance data comes from the Taoswap API, not a subnet.",
    ],
    watches: ["recent scans", "SN6", "SN8", "SN50", "SN60", "SN64"],
  },
];

export const agentDef = (id: string) => AGENTS.find((a) => a.id === id) ?? null;

type Outcome = { decisions: AgentDecision[]; callIds: string[]; summary?: string; summarySource?: "chutes" | "template" };
const pct = (x: number) => `${Math.round(x * 100)}%`;

async function runAtlas(): Promise<Outcome> {
  const views = await Promise.all(MARKET.map((a) => assetView(a, "24h")));
  const decisions = views.map((v): AgentDecision => {
    const vol = v.forecast?.volatility ?? null;
    const s = v.signal.score;
    const facts = `signal ${s > 0 ? "+" : ""}${s}${vol != null ? `, volatility ${pct(vol)}` : ""}${v.consensus ? `, miners ${pct(v.consensus.long)} long / ${pct(v.consensus.short)} short` : ""}`;
    if (s <= -30 || (vol != null && vol > 1.2)) return { target: v.asset, action: "risk-off", tone: "bad", reason: facts, href: `/predict/${v.asset}` };
    if (s >= 30 && (vol == null || vol <= 1.0)) return { target: v.asset, action: "risk-on", tone: "ok", reason: facts, href: `/predict/${v.asset}` };
    return { target: v.asset, action: "neutral", tone: "neutral", reason: facts, href: `/predict/${v.asset}` };
  });
  return { decisions, callIds: views.flatMap((v) => v.calls.map((c) => c.id)) };
}

async function runNimbus(): Promise<Outcome> {
  const callIds: string[] = [];
  const decisions: AgentDecision[] = [];
  for (const p of POSITIONS) {
    const target = `${p.asset} ${p.side} ${p.leverage}x`;
    try {
      const v0 = await assetView(p.asset, "24h");
      if (!v0.forecast) throw new Error(v0.forecastError ?? "no forecast");
      const entry = v0.forecast.spot * (1 + p.entryMove);
      const v = await positionView(p.asset, "24h", { side: p.side, entry, size: p.size, leverage: p.leverage });
      callIds.push(...v.calls.map((c) => c.id));
      const q = v.risk.liquidationProbability;
      const reason = `liquidation at ${v.risk.liquidationPrice.toPrecision(6)}, ${pct(q)} chance within 24h, 95% VaR $${Math.round(v.risk.var95)}`;
      const [action, tone]: [string, AgentDecision["tone"]] = q >= 0.4 ? ["close", "bad"] : q >= 0.15 ? ["reduce", "warn"] : q >= 0.05 ? ["watch", "neutral"] : ["hold", "ok"];
      decisions.push({ target, action, tone, reason, href: `/predict/${p.asset}` });
    } catch (e) {
      decisions.push({ target, action: "no data", tone: "warn", reason: e instanceof Error ? e.message : String(e) });
    }
  }
  return { decisions, callIds };
}

async function runLumen(): Promise<Outcome> {
  const v = await eventsView();
  if (v.error) return { decisions: ENTITIES.map((e) => ({ target: e, action: "no data", tone: "warn", reason: v.error! })), callIds: v.calls.map((c) => c.id) };
  const decisions = ENTITIES.map((entity): AgentDecision => {
    const q = entity.toLowerCase();
    const mine = v.groups.filter((g) => isConflict(g.relation) && (g.entity.toLowerCase().includes(q) || (g.counterparty ?? "").toLowerCase().includes(q)));
    const top = mine.sort((a, b) => b.probability - a.probability)[0];
    const href = `/brief/${encodeURIComponent(entity)}`;
    if (!top) return { target: entity, action: "quiet", tone: "ok", reason: "no conflict-type statements in the latest round", href };
    const reason = `${top.entity} ${top.relation?.toLowerCase().replace(/_/g, " ")} ${top.counterparty ?? ""}: ${pct(top.probability)} (${top.miners} miners)`;
    if (top.probability >= 0.5) return { target: entity, action: "alert", tone: "bad", reason, href };
    if (top.probability >= 0.2) return { target: entity, action: "monitor", tone: "warn", reason, href };
    return { target: entity, action: "quiet", tone: "ok", reason, href };
  });
  return { decisions, callIds: v.calls.map((c) => c.id) };
}

async function runQuill(): Promise<Outcome> {
  let scans = await store.scans(5);
  const callIds: string[] = [];
  if (!scans.length) {
    const s = await createScan("Sample vault (agent quill)", [{ path: "Vault.sol", content: SAMPLE_CONTRACT }]);
    callIds.push(...s.callIds);
    scans = [s];
  }
  const decisions: AgentDecision[] = [];
  for (const s0 of scans) {
    const s = (await refreshScan(s0.id)) ?? s0;
    callIds.push(...s.callIds);
    const href = `/security/${s.id}`;
    const engine = s.engine === "bitsec" ? "Bitsec" : "heuristic rules";
    if (s.status === "running") decisions.push({ target: s.name, action: "caution", tone: "warn", reason: `the ${engine} scan is still running`, href });
    else if (s.status === "failed") decisions.push({ target: s.name, action: "caution", tone: "warn", reason: `the scan failed: ${s.error ?? "unknown error"}`, href });
    else {
      const sec = securityScore(s.findings);
      const worst = s.findings[0];
      const reason = `score ${sec.score}/100 from ${engine}${worst ? `; worst: ${worst.title} (${worst.severity})` : "; no findings"}`;
      decisions.push(sec.score < 30 ? { target: s.name, action: "block", tone: "bad", reason, href } : sec.score < 60 ? { target: s.name, action: "caution", tone: "warn", reason, href } : { target: s.name, action: "pass", tone: "ok", reason, href });
    }
  }
  try {
    for (const { row, gov } of await dependencyGovernance()) {
      callIds.push(...gov.calls.map((c) => c.id));
      const worst = gov.flags.find((f) => f.weight > 0);
      const reason = `governance ${gov.score}/100${worst ? `; ${worst.label.toLowerCase()}: ${worst.detail}` : "; no findings"}`;
      const target = `SN${row.netuid} ${row.name}`;
      const href = `/market/${row.netuid}#governance`;
      decisions.push(gov.score < 50 ? { target, action: "block", tone: "bad", reason, href } : gov.score < 75 ? { target, action: "caution", tone: "warn", reason, href } : { target, action: "pass", tone: "ok", reason, href });
    }
  } catch {
    // Market data is optional for the auditor; contract verdicts stand on their own.
  }
  return { decisions, callIds: [...new Set(callIds)] };
}

const TONE_ORDER: AgentDecision["tone"][] = ["bad", "warn", "neutral", "ok"];

async function runCoordinator(): Promise<Outcome> {
  const latest = await latestRuns();
  const others = AGENTS.filter((a) => a.id !== "vibit");
  const flagged = others
    .flatMap((a) => (latest[a.id]?.decisions ?? []).map((d) => ({ agent: a.id, ...d })))
    .filter((d) => d.tone === "bad" || d.tone === "warn")
    .sort((x, y) => TONE_ORDER.indexOf(x.tone) - TONE_ORDER.indexOf(y.tone));
  const decisions: AgentDecision[] = others.map((a) => {
    const r = latest[a.id];
    if (!r) return { target: a.name, action: "not run", tone: "neutral", reason: "no run yet", href: `/agents/${a.id}` };
    const worst = [...r.decisions].sort((x, y) => TONE_ORDER.indexOf(x.tone) - TONE_ORDER.indexOf(y.tone))[0];
    const n = r.decisions.filter((d) => d.tone === "bad" || d.tone === "warn").length;
    return { target: a.name, action: n ? `${n} flagged` : "all clear", tone: worst?.tone === "bad" ? "bad" : n ? "warn" : "ok", reason: worst ? `${worst.target}: ${worst.action} (${worst.reason})` : "no decisions", href: `/agents/${a.id}` };
  });
  // One sentence per agent, so a busy agent cannot push another agent's warning out of the briefing.
  const template = () => {
    if (!flagged.length) return "No agent flagged anything in its latest run.";
    const byAgent = others
      .map((a) => ({ a, items: flagged.filter((d) => d.agent === a.id) }))
      .filter((x) => x.items.length)
      .map(({ a, items }) => `${a.name} (${a.role.toLowerCase()}): ${items.map((d) => `${d.action} ${d.target}`).join(", ")}; first: ${items[0].reason}.`);
    return `${flagged.length} item(s) need attention. ${byAgent.join(" ")}`;
  };
  const { data, call } = await complete(
    "agent_briefing",
    [
      { role: "system", content: "You coordinate risk agents. From the JSON list of flagged decisions only, write a briefing under 120 words: what needs attention first and why. No trading advice. Plain language." },
      { role: "user", content: JSON.stringify(flagged.slice(0, 12)) },
    ],
    template,
    260,
  );
  return { decisions, callIds: [call.id], summary: data.text, summarySource: data.model.includes("mock") ? "template" : "chutes" };
}

const RUNNERS: Record<AgentId, () => Promise<Outcome>> = { vibit: runCoordinator, atlas: runAtlas, nimbus: runNimbus, lumen: runLumen, quill: runQuill };

function summarize(def: AgentDef, decisions: AgentDecision[]): string {
  const flagged = decisions.filter((d) => d.tone === "bad" || d.tone === "warn");
  if (!decisions.length) return "Nothing to review.";
  if (!flagged.length) return `${def.role}: ${decisions.length} checked, nothing flagged.`;
  return `${def.role}: ${flagged.map((d) => `${d.action} ${d.target}`).join(", ")}.`;
}

export async function runAgent(id: AgentId): Promise<AgentRun> {
  const def = agentDef(id)!;
  let run: AgentRun;
  try {
    const o = await RUNNERS[id]();
    run = { id: newId("run"), agent: id, at: new Date().toISOString(), decisions: o.decisions, summary: o.summary ?? summarize(def, o.decisions), summarySource: o.summarySource ?? "template", callIds: [...new Set(o.callIds)] };
  } catch (e) {
    run = { id: newId("run"), agent: id, at: new Date().toISOString(), decisions: [], summary: "The run failed.", summarySource: "template", callIds: [], error: e instanceof Error ? e.message : String(e) };
  }
  return store.addAgentRun(run);
}

/** Runs the four specialists in parallel, then the coordinator on their results. */
export async function runAll(): Promise<AgentRun[]> {
  const specialists = await Promise.all(AGENTS.filter((a) => a.id !== "vibit").map((a) => runAgent(a.id)));
  return [...specialists, await runAgent("vibit")];
}

export async function latestRuns(): Promise<Partial<Record<AgentId, AgentRun>>> {
  const out: Partial<Record<AgentId, AgentRun>> = {};
  for (const r of await store.agentRuns({ limit: 500 })) if (!out[r.agent as AgentId]) out[r.agent as AgentId] = r;
  return out;
}

/** Runs everything once if an agent has never run or its last run is older than maxAgeMs. Used by pages. */
export async function ensureFresh(maxAgeMs = 30 * 60_000): Promise<Partial<Record<AgentId, AgentRun>>> {
  const latest = await latestRuns();
  const stale = AGENTS.some((a) => !latest[a.id] || Date.now() - Date.parse(latest[a.id]!.at) > maxAgeMs);
  if (stale) await runAll();
  return stale ? latestRuns() : latest;
}

export const isAgentId = (v: string): v is AgentId => AGENTS.some((a) => a.id === v);
