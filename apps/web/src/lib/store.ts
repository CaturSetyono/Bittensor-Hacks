// Server-side store for call records, scans, forecast snapshots, the watchlist and alerts.
// It lives in memory on one server instance. Set VIBIT_STORE_FILE to a writable path to keep it on disk between
// restarts in development. A hosted database is still an open decision; this interface is what it will implement.
import { promises as fs } from "node:fs";
import type { CallRecord, Horizon, ScanReport } from "./subnets/types";

export type ForecastSnapshot = {
  id: string;
  subnet: "synth" | "vanta";
  asset: string;
  horizon: Horizon;
  madeAt: string;
  dueAt: string;
  spot: number;
  p05: number;
  p50: number;
  p95: number;
  /** Filled in once the horizon has passed. */
  realized?: number;
  callId: string;
};

export type WatchItem = { id: string; kind: "asset" | "contract" | "entity"; target: string; addedAt: string };

export type Alert = { id: string; watchId: string; kind: string; message: string; at: string; callId?: string };

export type AgentDecision = { target: string; action: string; tone: "ok" | "warn" | "bad" | "neutral"; reason: string; href?: string };
export type AgentRun = { id: string; agent: string; at: string; decisions: AgentDecision[]; summary: string; summarySource: "chutes" | "template"; callIds: string[]; error?: string };

type Data = { calls: CallRecord[]; scans: ScanReport[]; forecasts: ForecastSnapshot[]; watch: WatchItem[]; alerts: Alert[]; agentRuns: AgentRun[] };

const MAX_CALLS = 2000;
const empty = (): Data => ({ calls: [], scans: [], forecasts: [], watch: [], alerts: [], agentRuns: [] });
const holder = globalThis as { vibitStore?: { data: Data; loaded: Promise<void> | null } };

function slot() {
  holder.vibitStore ??= { data: empty(), loaded: null };
  return holder.vibitStore;
}

async function ready(): Promise<Data> {
  const s = slot();
  const file = process.env.VIBIT_STORE_FILE;
  if (file && !s.loaded) {
    s.loaded = fs
      .readFile(file, "utf8")
      .then((raw) => {
        s.data = { ...empty(), ...(JSON.parse(raw) as Partial<Data>) };
      })
      .catch(() => undefined);
  }
  if (s.loaded) await s.loaded;
  return s.data;
}

let pending: NodeJS.Timeout | null = null;
function persist() {
  const file = process.env.VIBIT_STORE_FILE;
  if (!file || pending) return;
  pending = setTimeout(() => {
    pending = null;
    void fs.writeFile(file, JSON.stringify(slot().data)).catch(() => undefined);
  }, 250);
}

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const store = {
  async addCall(c: CallRecord) {
    const d = await ready();
    d.calls.unshift(c);
    if (d.calls.length > MAX_CALLS) d.calls.length = MAX_CALLS;
    persist();
  },
  async calls(filter: { subnet?: string; limit?: number } = {}) {
    const d = await ready();
    const list = filter.subnet ? d.calls.filter((c) => c.subnet === filter.subnet) : d.calls;
    return list.slice(0, filter.limit ?? 200);
  },
  async call(id: string) {
    return (await ready()).calls.find((c) => c.id === id) ?? null;
  },

  async saveScan(s: ScanReport) {
    const d = await ready();
    const i = d.scans.findIndex((x) => x.id === s.id);
    if (i >= 0) d.scans[i] = s;
    else d.scans.unshift(s);
    persist();
  },
  async scan(id: string) {
    return (await ready()).scans.find((s) => s.id === id) ?? null;
  },
  async scans(limit = 50) {
    return (await ready()).scans.slice(0, limit);
  },

  async addForecast(f: ForecastSnapshot) {
    const d = await ready();
    d.forecasts.unshift(f);
    persist();
  },
  async forecasts() {
    return (await ready()).forecasts;
  },
  async updateForecast(id: string, realized: number) {
    const f = (await ready()).forecasts.find((x) => x.id === id);
    if (f) {
      f.realized = realized;
      persist();
    }
  },

  async watchlist() {
    return (await ready()).watch;
  },
  async addWatch(item: Omit<WatchItem, "id" | "addedAt">) {
    const d = await ready();
    const existing = d.watch.find((w) => w.kind === item.kind && w.target === item.target);
    if (existing) return existing;
    const w: WatchItem = { ...item, id: newId("w"), addedAt: new Date().toISOString() };
    d.watch.push(w);
    persist();
    return w;
  },
  async removeWatch(id: string) {
    const d = await ready();
    d.watch = d.watch.filter((w) => w.id !== id);
    persist();
  },
  async addAlert(a: Omit<Alert, "id" | "at">) {
    const d = await ready();
    const alert: Alert = { ...a, id: newId("a"), at: new Date().toISOString() };
    d.alerts.unshift(alert);
    if (d.alerts.length > 500) d.alerts.length = 500;
    persist();
    return alert;
  },
  async alerts(limit = 50) {
    return (await ready()).alerts.slice(0, limit);
  },

  async addAgentRun(r: AgentRun) {
    const d = await ready();
    d.agentRuns.unshift(r);
    if (d.agentRuns.length > 500) d.agentRuns.length = 500;
    persist();
    return r;
  },
  async agentRuns(filter: { agent?: string; limit?: number } = {}) {
    const d = await ready();
    const list = filter.agent ? d.agentRuns.filter((r) => r.agent === filter.agent) : d.agentRuns;
    return list.slice(0, filter.limit ?? 50);
  },

  /** Tests only. */
  async reset() {
    slot().data = empty();
  },
};
