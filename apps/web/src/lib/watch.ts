// Watchlist checks, run by /api/cron/watch or the "Check now" button. Alerts are deduplicated per item and kind for 6 hours.
import { assetView, eventsView, isAsset, type Asset } from "./service";
import { refreshScan } from "./security/scan";
import { store, type WatchItem } from "./store";

const DEDUPE_MS = 6 * 60 * 60_000;
export const VOL_ALERT = 1.0;
export const EVENT_ALERT = 0.5;

async function alertOnce(w: WatchItem, kind: string, message: string, callId?: string) {
  const recent = await store.alerts(200);
  const dup = recent.some((a) => a.watchId === w.id && a.kind === kind && Date.now() - Date.parse(a.at) < DEDUPE_MS);
  if (!dup) await store.addAlert({ watchId: w.id, kind, message, callId });
}

export async function checkWatch(w: WatchItem): Promise<void> {
  if (w.kind === "asset" && isAsset(w.target)) {
    const v = await assetView(w.target as Asset, "24h");
    const callId = v.calls[0]?.id;
    if (v.forecast && v.forecast.volatility > VOL_ALERT) await alertOnce(w, "volatility", `${w.target} forecast volatility is ${(v.forecast.volatility * 100).toFixed(0)}%, above ${VOL_ALERT * 100}%.`, callId);
    if (Math.abs(v.signal.score) >= 60) await alertOnce(w, "signal", `${w.target} market signal is ${v.signal.score > 0 ? "+" : ""}${v.signal.score}.`, callId);
  } else if (w.kind === "entity") {
    const ev = await eventsView(w.target);
    const top = ev.groups.find((g) => g.probability >= EVENT_ALERT);
    if (top) await alertOnce(w, "event", `${top.entity} ${top.relation?.toLowerCase().replace(/_/g, " ") ?? "event"} ${top.counterparty ?? ""}: ${(top.probability * 100).toFixed(0)}% by ${top.horizonEnd.slice(0, 10)} (${top.miners} miner${top.miners > 1 ? "s" : ""}).`, ev.calls[0]?.id);
  } else if (w.kind === "contract") {
    const before = await store.scan(w.target);
    const after = await refreshScan(w.target);
    if (before?.status === "running" && after?.status === "done") await alertOnce(w, "scan", `Scan of ${after.name} finished with ${after.findings.length} finding(s).`);
  }
}

export async function checkAll(): Promise<{ checked: number; alerts: number }> {
  const items = await store.watchlist();
  const before = (await store.alerts(500)).length;
  for (const w of items) await checkWatch(w).catch(() => undefined);
  return { checked: items.length, alerts: (await store.alerts(500)).length - before };
}
