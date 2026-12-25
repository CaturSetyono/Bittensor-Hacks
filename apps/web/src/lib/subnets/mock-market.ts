// Deterministic mock market data for VIBIT_DATA=mock. Values are generated, not real prices, and every screen that
// shows them carries a "mock" label. A seed per asset and hour keeps them stable across reloads.

export const ASSETS = ["BTC", "ETH", "SOL", "XRP", "HYPE", "HBAR"] as const;
export type Asset = (typeof ASSETS)[number];

/** Reference levels for mock mode only. */
const BASE: Record<Asset, { spot: number; vol: number }> = {
  BTC: { spot: 96_400, vol: 0.52 },
  ETH: { spot: 3_420, vol: 0.68 },
  SOL: { spot: 182, vol: 0.86 },
  XRP: { spot: 2.21, vol: 0.79 },
  HYPE: { spot: 27.4, vol: 1.12 },
  HBAR: { spot: 0.274, vol: 0.92 },
};

export const isAsset = (s: string): s is Asset => (ASSETS as readonly string[]).includes(s.toUpperCase());

/** mulberry32: small seeded PRNG. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function mockSpot(asset: Asset, hour: number): { spot: number; vol: number } {
  const r = rng(seedOf(asset, hour));
  const drift = (r() - 0.5) * 0.04;
  const volShift = 1 + (r() - 0.5) * 0.3;
  return { spot: BASE[asset].spot * (1 + drift), vol: BASE[asset].vol * volShift };
}

export function mockConsensus(asset: Asset, hour: number) {
  const r = rng(seedOf("vanta", asset, Math.floor(hour / 6)));
  const long = 0.25 + r() * 0.45;
  const short = (1 - long) * (0.35 + r() * 0.5);
  const flat = Math.max(0, 1 - long - short);
  return { long, short, flat, miners: 40 + Math.floor(r() * 120), topMinerReturn: (r() - 0.35) * 0.18 };
}
