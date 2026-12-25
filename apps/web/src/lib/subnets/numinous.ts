// SN6 Numinous: forecasts of news events between entities (companies, countries, groups).
// Public API, no key: https://api.numinouslabs.io/api/openapi.json
import fixture from "./fixtures/numinous.json";
import { getJson, memo, recordCall } from "./call";
import { isLive } from "./registry";
import type { EventForecast, EventRound, Result } from "./types";

const BASE = process.env.NUMINOUS_API_URL ?? "https://api.numinouslabs.io";

type ApiRound = {
  id: string;
  published_at: string;
  deadline_at: string;
  horizon_end_at: string;
  status: string;
  questions: number;
  forecasts: number | null;
  miners: number | null;
};
type ApiStatement = { head: string; relation: string; tail: string | null; place: string | null; distribution: number[]; rationale: string | null };
type ApiForecast = {
  round_id: string;
  question: { id: string; entity: string; counterparty: string | null; relation: string | null; place: string | null; horizon_end_at: string };
  miner_uid: number;
  received_at: string;
  statements: { status?: string; statement: ApiStatement }[];
};
type ApiCompany = { entity_id: string; name: string; relationships: number; relationships_last_week: number; latest_at: string };

export type Company = { id: string; name: string; relationships: number; lastWeek: number; latestAt: string };

/** The last bucket of a distribution is "does not happen before the horizon". */
export function probabilityOf(distribution: number[]): number {
  if (!distribution.length) return 0;
  const p = 1 - distribution[distribution.length - 1];
  return Math.min(1, Math.max(0, Number(p.toFixed(4))));
}

const toRound = (r: ApiRound): EventRound => ({
  id: r.id,
  publishedAt: r.published_at,
  deadlineAt: r.deadline_at,
  horizonEndAt: r.horizon_end_at,
  status: r.status,
  questions: r.questions,
  forecasts: r.forecasts,
  miners: r.miners,
});

export function toEventForecasts(list: ApiForecast[]): EventForecast[] {
  const out: EventForecast[] = [];
  for (const f of list) {
    for (const s of f.statements) {
      const st = s.statement;
      if (!Array.isArray(st.distribution) || st.distribution.length < 2) continue;
      out.push({
        questionId: f.question.id,
        roundId: f.round_id,
        entity: st.head,
        counterparty: st.tail,
        relation: st.relation,
        place: st.place,
        horizonEnd: f.question.horizon_end_at,
        probability: probabilityOf(st.distribution),
        minerUid: f.miner_uid,
        receivedAt: f.received_at,
        rationale: st.rationale,
      });
    }
  }
  return out;
}

export type EventGroup = {
  key: string;
  entity: string;
  relation: string | null;
  counterparty: string | null;
  place: string | null;
  horizonEnd: string;
  /** Mean probability across the miners that made this statement. */
  probability: number;
  miners: number;
};

/** Groups the same statement from different miners, so the UI shows one consensus line per event. */
export function groupEvents(list: EventForecast[]): EventGroup[] {
  const map = new Map<string, EventGroup & { sum: number }>();
  for (const e of list) {
    const key = [e.entity, e.relation, e.counterparty, e.place].join("|");
    const g = map.get(key) ?? { key, entity: e.entity, relation: e.relation, counterparty: e.counterparty, place: e.place, horizonEnd: e.horizonEnd, probability: 0, miners: 0, sum: 0 };
    g.sum += e.probability;
    g.miners += 1;
    g.probability = Number((g.sum / g.miners).toFixed(4));
    map.set(key, g);
  }
  return [...map.values()].map((g) => { const { sum, ...rest } = g; void sum; return rest; }).sort((a, b) => b.miners - a.miners || b.probability - a.probability);
}

export async function rounds(limit = 5): Promise<Result<EventRound[]>> {
  const live = isLive("numinous");
  const endpoint = `${BASE}/api/v3/dkg/rounds?limit=${limit}`;
  return memo(`numinous-rounds:${limit}:${live}`, 10 * 60_000, () => recordCall({ subnet: "numinous", operation: "rounds", endpoint, input: { limit }, source: live ? "live" : "mock" }, async () => {
    const data = live ? await getJson<{ rounds: ApiRound[] }>(endpoint) : (fixture.rounds as { rounds: ApiRound[] });
    return data.rounds.slice(0, limit).map(toRound);
  }));
}

export const MAX_LIMIT = 200;

/** Released forecasts of the newest round that has them. Optional case-insensitive entity filter. */
export async function eventForecasts(opts: { entity?: string; limit?: number } = {}): Promise<Result<{ round: EventRound | null; events: EventForecast[] }>> {
  const live = isLive("numinous");
  // The API rejects limit > 200 (HTTP 422).
  const limit = Math.min(Math.max(1, opts.limit ?? 200), MAX_LIMIT);
  const input = { entity: opts.entity ?? null, limit };
  return memo(`numinous-events:${input.entity}:${limit}:${live}`, 10 * 60_000, () => recordCall({ subnet: "numinous", operation: "event_forecasts", endpoint: `${BASE}/api/v3/dkg/rounds/{id}/forecasts`, input, source: live ? "live" : "mock" }, async () => {
    let round: EventRound | null = null;
    let list: ApiForecast[];
    if (live) {
      const r = await getJson<{ rounds: ApiRound[] }>(`${BASE}/api/v3/dkg/rounds?limit=5`);
      const withData = r.rounds.find((x) => (x.forecasts ?? 0) > 0);
      round = withData ? toRound(withData) : null;
      list = round ? (await getJson<{ forecasts: ApiForecast[] }>(`${BASE}/api/v3/dkg/rounds/${round.id}/forecasts?limit=${limit}`, { timeoutMs: 30_000 })).forecasts : [];
    } else {
      const r = (fixture.rounds as { rounds: ApiRound[] }).rounds.find((x) => (x.forecasts ?? 0) > 0);
      round = r ? toRound(r) : null;
      list = fixture.forecasts as ApiForecast[];
    }
    let events = toEventForecasts(list);
    const q = opts.entity?.trim().toLowerCase();
    if (q) events = events.filter((e) => e.entity.toLowerCase().includes(q) || (e.counterparty ?? "").toLowerCase().includes(q));
    return { round, events };
  }));
}

export async function companies(): Promise<Result<Company[]>> {
  const live = isLive("numinous");
  const endpoint = `${BASE}/api/v3/dkg/graph/companies`;
  return memo(`numinous-companies:${live}`, 60 * 60_000, () => recordCall({ subnet: "numinous", operation: "companies", endpoint, input: {}, source: live ? "live" : "mock" }, async () => {
    const list = live ? (await getJson<{ companies: ApiCompany[] }>(endpoint)).companies : (fixture.companies as ApiCompany[]);
    return list.map((c) => ({ id: c.entity_id, name: c.name, relationships: c.relationships, lastWeek: c.relationships_last_week, latestAt: c.latest_at }));
  }));
}
