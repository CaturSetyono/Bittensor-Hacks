// Small numeric helpers for forecast fans: lognormal quantiles and probability interpolation.

export const Z = { p05: -1.6449, p20: -0.8416, p50: 0, p80: 0.8416, p95: 1.6449 } as const;
const HOURS_PER_YEAR = 24 * 365;

/** Price at quantile z after `hours`, for annualised volatility `vol`, with zero drift in log space. */
export function lognormalQuantile(spot: number, vol: number, hours: number, z: number): number {
  const t = hours / HOURS_PER_YEAR;
  const s = vol * Math.sqrt(t);
  return spot * Math.exp(-0.5 * s * s + s * z);
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26), error below 1.5e-7. */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp((-x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/**
 * Fits a lognormal to the 5% and 95% price bands at the horizon and returns P(price <= level).
 * Used when the forecast only gives percentiles.
 */
export function probBelow(level: number, band: { p05: number; p50: number; p95: number }): number {
  if (level <= 0) return 0;
  const mu = Math.log(band.p50);
  const sigma = (Math.log(band.p95) - Math.log(band.p05)) / (2 * Z.p95);
  if (!(sigma > 0)) return level >= band.p50 ? 1 : 0;
  return normCdf((Math.log(level) - mu) / sigma);
}

/** Implied annualised volatility from a 5–95% band over `hours`. */
export function impliedVol(band: { p05: number; p95: number }, hours: number): number {
  const s = (Math.log(band.p95) - Math.log(band.p05)) / (2 * Z.p95);
  return s / Math.sqrt(hours / HOURS_PER_YEAR);
}
