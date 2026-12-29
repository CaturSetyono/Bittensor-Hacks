// Shared types for the subnet adapters. Every adapter returns data plus the CallRecord of the call that produced it,
// so any number shown in the UI can be traced back to one subnet call.

export type SubnetId = "synth" | "vanta" | "numinous" | "bitsec" | "chutes" | "chaininsights";
export type Sector = "prediction" | "security" | "inference";

export type SubnetMeta = {
  id: SubnetId;
  netuid: number;
  name: string;
  sector: Sector;
  produces: string;
  docs: string;
  /** Environment variable that must be set for live calls; undefined when the API needs no key. */
  keyEnv?: string;
  /** Netuid confirmed on taostats or TaoMarketCap, with the date. Anything unconfirmed says so. */
  verified: string;
};

/** "live": a real subnet call. "mock": recorded or generated data, labeled as such everywhere it is shown. */
export type Source = "live" | "mock";

export type CallRecord = {
  id: string;
  subnet: SubnetId;
  netuid: number;
  operation: string;
  endpoint: string;
  source: Source;
  startedAt: string;
  latencyMs: number;
  inputHash: string;
  outputHash: string | null;
  status: "ok" | "error";
  error?: string;
  /** Estimated cost in USD for paid APIs, when it is known. */
  costUsd?: number;
};

export type Result<T> = { data: T; call: CallRecord };

// ---- Prediction ----

export type Horizon = "1h" | "24h";

/** One point of a forecast fan: the price at each percentile at a given time. */
export type FanPoint = { t: string; p05: number; p20: number; p50: number; p80: number; p95: number };

export type PriceForecast = {
  asset: string;
  horizon: Horizon;
  spot: number;
  generatedAt: string;
  points: FanPoint[];
  /** Forecast volatility over the horizon, annualised, as a fraction (0.65 = 65%). */
  volatility: number;
};

export type MinerConsensus = {
  asset: string;
  long: number;
  short: number;
  flat: number;
  miners: number;
  /** Average return of the top miners over their reporting window, as a fraction. */
  topMinerReturn: number;
  asOf: string;
  /** Tier 0 data is delayed 24 hours. */
  delayed: boolean;
};

export type EventForecast = {
  questionId: string;
  roundId: string;
  entity: string;
  counterparty: string | null;
  relation: string | null;
  place: string | null;
  horizonEnd: string;
  /** Probability that the event happens before horizonEnd: 1 minus the "not within horizon" bucket. */
  probability: number;
  minerUid: number;
  receivedAt: string;
  rationale: string | null;
};

export type EventRound = {
  id: string;
  publishedAt: string;
  deadlineAt: string;
  horizonEndAt: string;
  status: string;
  questions: number;
  forecasts: number | null;
  miners: number | null;
};

// ---- Security ----

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type Finding = {
  id: string;
  title: string;
  severity: Severity;
  description: string;
  file: string;
  line: number | null;
  recommendation: string;
};

export type ScanStatus = "queued" | "running" | "done" | "failed";

export type ScanReport = {
  id: string;
  name: string;
  sourceHash: string;
  status: ScanStatus;
  engine: "bitsec" | "heuristic";
  createdAt: string;
  finishedAt: string | null;
  findings: Finding[];
  summary: string | null;
  error?: string;
  /** Job id at the Bitsec worker while a scan runs there. */
  jobId?: string;
  callIds: string[];
};
