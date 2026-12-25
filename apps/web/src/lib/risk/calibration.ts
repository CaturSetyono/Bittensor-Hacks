// Calibration: did the real price land inside the forecast band? The realized price for a forecast is the spot of
// a later forecast for the same asset made within 60 minutes of the first one's due time. That way no extra calls are needed.
import { store, type ForecastSnapshot } from "../store";

const WINDOW_MS = 60 * 60_000;

export function settle(list: ForecastSnapshot[], now = Date.now()): { id: string; realized: number }[] {
  const out: { id: string; realized: number }[] = [];
  for (const f of list) {
    if (f.realized != null || Date.parse(f.dueAt) > now) continue;
    const due = Date.parse(f.dueAt);
    let best: ForecastSnapshot | null = null;
    for (const g of list) {
      if (g.asset !== f.asset || g.id === f.id) continue;
      const d = Math.abs(Date.parse(g.madeAt) - due);
      if (d <= WINDOW_MS && (!best || d < Math.abs(Date.parse(best.madeAt) - due))) best = g;
    }
    if (best) out.push({ id: f.id, realized: best.spot });
  }
  return out;
}

export type Calibration = {
  asset: string;
  horizon: string;
  settled: number;
  pending: number;
  /** Share of settled forecasts where the real price fell inside the 5–95% band. A calibrated forecast is near 90%. */
  coverage: number | null;
  /** Mean absolute error of the median, as a fraction of spot. */
  medianError: number | null;
};

export function summarize(list: ForecastSnapshot[]): Calibration[] {
  const groups = new Map<string, ForecastSnapshot[]>();
  for (const f of list) {
    const k = `${f.asset}|${f.horizon}`;
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  return [...groups.entries()].map(([k, fs]) => {
    const [asset, horizon] = k.split("|");
    const done = fs.filter((f) => f.realized != null);
    const inside = done.filter((f) => f.realized! >= f.p05 && f.realized! <= f.p95).length;
    const err = done.reduce((s, f) => s + Math.abs(f.realized! - f.p50) / f.spot, 0);
    return {
      asset,
      horizon,
      settled: done.length,
      pending: fs.length - done.length,
      coverage: done.length ? inside / done.length : null,
      medianError: done.length ? err / done.length : null,
    };
  });
}

export async function calibration(): Promise<{ rows: Calibration[]; recent: ForecastSnapshot[] }> {
  const list = await store.forecasts();
  for (const s of settle(list)) await store.updateForecast(s.id, s.realized);
  const fresh = await store.forecasts();
  return { rows: summarize(fresh).sort((a, b) => a.asset.localeCompare(b.asset)), recent: fresh.slice(0, 30) };
}
