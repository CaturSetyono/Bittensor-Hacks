// Use cases shared by pages, the REST API and the MCP endpoint. Each one returns data together with the
// call records behind it, so callers can show provenance.
import { eventPressure, isConflict, marketSignal, riskLevel, securityScore, type RiskLevel, type Signal } from "./risk/score";
import { positionRisk, type PositionInput, type PositionRisk } from "./risk/position";
import { newId, store } from "./store";
import { SubnetError } from "./subnets/call";
import { complete } from "./subnets/chutes";
import { ASSETS, isAsset, type Asset } from "./subnets/mock-market";
import { eventForecasts, groupEvents, type EventGroup } from "./subnets/numinous";
import { liquidationTable, priceForecast, synthCovers, type LiquidationTable } from "./subnets/synth";
import type { CallRecord, EventRound, Horizon, MinerConsensus, PriceForecast, ScanReport } from "./subnets/types";
import { minerConsensus } from "./subnets/vanta";

export { ASSETS, isAsset, type Asset };

export class InputError extends Error {}

/** Keeps a failed subnet call as a visible error instead of failing the whole page. */
async function attempt<T>(fn: () => Promise<{ data: T; call: CallRecord }>): Promise<{ data: T | null; call: CallRecord | null; error: string | null }> {
  try {
    const r = await fn();
    return { data: r.data, call: r.call, error: null };
  } catch (e) {
    return { data: null, call: e instanceof SubnetError ? e.call : null, error: e instanceof Error ? e.message : String(e) };
  }
}

export function parseAsset(v: string | null | undefined): Asset {
  const a = (v ?? "").toUpperCase();
  if (!isAsset(a)) throw new InputError(`Unknown asset. Use one of ${ASSETS.join(", ")}.`);
  return a;
}

export function parseHorizon(v: string | null | undefined): Horizon {
  if (v == null || v === "") return "24h";
  if (v !== "1h" && v !== "24h") throw new InputError("horizon must be 1h or 24h");
  return v;
}

// ---- Prediction ----

export type AssetView = {
  asset: Asset;
  horizon: Horizon;
  forecast: PriceForecast | null;
  forecastError: string | null;
  consensus: MinerConsensus | null;
  consensusError: string | null;
  macro: { pressure: number | null; top: EventGroup[]; round: EventRound | null; error: string | null };
  signal: Signal;
  risk: RiskLevel;
  calls: CallRecord[];
};

export async function macroEvents(limit = 8) {
  const r = await attempt(() => eventForecasts({ limit: 200 }));
  const groups = r.data ? groupEvents(r.data.events) : [];
  const conflict = groups.filter((g) => isConflict(g.relation));
  return { pressure: eventPressure(groups), top: conflict.slice(0, limit), round: r.data?.round ?? null, error: r.error, call: r.call };
}

export async function assetView(asset: Asset, horizon: Horizon): Promise<AssetView> {
  const [f, c, m] = await Promise.all([
    synthCovers(asset) ? attempt(() => priceForecast(asset, horizon)) : Promise.resolve({ data: null, call: null, error: `Synth does not cover ${asset}.` }),
    attempt(() => minerConsensus(asset)),
    macroEvents(),
  ]);
  if (f.data && f.call) await snapshotForecast(f.data, f.call.id);
  const signal = marketSignal({ forecast: f.data, consensus: c.data, eventPressure: m.pressure });
  return {
    asset,
    horizon,
    forecast: f.data,
    forecastError: f.error,
    consensus: c.data,
    consensusError: c.error,
    macro: { pressure: m.pressure, top: m.top, round: m.round, error: m.error },
    signal,
    risk: riskLevel({ volatility: f.data?.volatility, eventPressure: m.pressure }),
    calls: [f.call, c.call, m.call].filter((x): x is CallRecord => Boolean(x)),
  };
}

/** Saves the forecast's end point so it can be checked against the real price later (calibration). At most one per asset, horizon and hour. */
async function snapshotForecast(f: PriceForecast, callId: string) {
  const last = f.points[f.points.length - 1];
  if (!last) return;
  const hour = f.generatedAt.slice(0, 13);
  const existing = await store.forecasts();
  if (existing.some((x) => x.asset === f.asset && x.horizon === f.horizon && x.madeAt.slice(0, 13) === hour)) return;
  await store.addForecast({ id: newId("fc"), subnet: "synth", asset: f.asset, horizon: f.horizon, madeAt: f.generatedAt, dueAt: last.t, spot: f.spot, p05: last.p05, p50: last.p50, p95: last.p95, callId });
}

export type PositionView = { risk: PositionRisk; synthTable: LiquidationTable | null; forecast: PriceForecast; calls: CallRecord[] };

export async function positionView(asset: Asset, horizon: Horizon, input: PositionInput): Promise<PositionView> {
  if (!(input.entry > 0) || !(input.size > 0) || !(input.leverage >= 1) || input.leverage > 100) throw new InputError("entry and size must be positive, and leverage between 1 and 100");
  if (!synthCovers(asset)) throw new InputError(`Position risk needs a Synth forecast, and Synth does not cover ${asset}.`);
  const { data: forecast, call } = await priceForecast(asset, horizon);
  const table = await liquidationTable(asset).catch(() => null);
  return { risk: positionRisk(forecast, input), synthTable: table?.data ?? null, forecast, calls: [call, ...(table ? [table.call] : [])] };
}

// ---- Events ----

export async function eventsView(entity?: string) {
  const r = await attempt(() => eventForecasts({ entity, limit: 200 }));
  const groups = r.data ? groupEvents(r.data.events) : [];
  return { round: r.data?.round ?? null, groups, raw: r.data?.events.length ?? 0, error: r.error, calls: r.call ? [r.call] : [] };
}

// ---- Risk Brief ----

export type Brief = {
  target: string;
  kind: "asset" | "contract" | "entity";
  title: string;
  risk: RiskLevel;
  market: Signal | null;
  volatility: number | null;
  security: { score: number; counts: Record<string, number>; scan: ScanReport } | null;
  events: { pressure: number | null; top: EventGroup[] };
  narrative: string;
  narrativeSource: "chutes" | "template";
  calls: CallRecord[];
  errors: string[];
};

function templateNarrative(b: Omit<Brief, "narrative" | "narrativeSource">): string {
  const parts: string[] = [`Overall risk is ${b.risk}.`];
  if (b.market) parts.push(`The market signal is ${b.market.score > 0 ? "+" : ""}${b.market.score} on a −100 to +100 scale.`);
  if (b.volatility != null) parts.push(`Forecast volatility is ${(b.volatility * 100).toFixed(0)}% annualised.`);
  if (b.security) parts.push(`The latest scan scores ${b.security.score}/100 with ${b.security.scan.findings.length} finding(s).`);
  if (b.events.top[0]) parts.push(`The most likely tracked event is ${b.events.top[0].entity} ${b.events.top[0].relation?.toLowerCase().replace(/_/g, " ")} ${b.events.top[0].counterparty ?? ""} at ${(b.events.top[0].probability * 100).toFixed(0)}%.`);
  return parts.join(" ");
}

export async function riskBrief(target: string): Promise<Brief> {
  const t = target.trim();
  if (!t) throw new InputError("target is required");
  const errors: string[] = [];
  let base: Omit<Brief, "narrative" | "narrativeSource">;

  if (isAsset(t.toUpperCase())) {
    const v = await assetView(t.toUpperCase() as Asset, "24h");
    for (const e of [v.forecastError, v.consensusError, v.macro.error]) if (e) errors.push(e);
    base = { target: v.asset, kind: "asset", title: `${v.asset} market risk`, risk: v.risk, market: v.signal, volatility: v.forecast?.volatility ?? null, security: null, events: { pressure: v.macro.pressure, top: v.macro.top.slice(0, 5) }, calls: v.calls, errors };
  } else if (t.startsWith("scan_")) {
    const scan = await store.scan(t);
    if (!scan) throw new InputError("No scan with that id.");
    const sec = scan.status === "done" ? securityScore(scan.findings) : null;
    const calls = (await Promise.all(scan.callIds.map((id) => store.call(id)))).filter((c): c is CallRecord => Boolean(c));
    if (scan.status !== "done") errors.push(`The scan is ${scan.status}.`);
    base = { target: t, kind: "contract", title: `${scan.name} contract risk`, risk: riskLevel({ security: sec?.score }), market: null, volatility: null, security: sec ? { ...sec, scan } : null, events: { pressure: null, top: [] }, calls, errors };
  } else {
    const ev = await eventsView(t);
    if (ev.error) errors.push(ev.error);
    const pressure = eventPressure(ev.groups);
    base = { target: t, kind: "entity", title: `${t} event risk`, risk: riskLevel({ eventPressure: pressure }), market: null, volatility: null, security: null, events: { pressure, top: ev.groups.slice(0, 8) }, calls: ev.calls, errors };
    if (!ev.groups.length && !ev.error) errors.push(`No released forecasts mention "${t}" in the latest round.`);
  }

  const facts = JSON.stringify({ title: base.title, risk: base.risk, market: base.market, volatility: base.volatility, security: base.security && { score: base.security.score, counts: base.security.counts }, events: base.events.top.slice(0, 5) });
  try {
    const { data, call } = await complete(
      "brief_narrative",
      [
        { role: "system", content: "Write a short risk brief (under 110 words) from the JSON facts only. No advice to buy or sell. Mention uncertainty. Plain language." },
        { role: "user", content: facts },
      ],
      () => templateNarrative(base),
      250,
    );
    return { ...base, narrative: data.text, narrativeSource: data.model.includes("mock") ? "template" : "chutes", calls: [...base.calls, call] };
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
    return { ...base, narrative: templateNarrative(base), narrativeSource: "template" };
  }
}
