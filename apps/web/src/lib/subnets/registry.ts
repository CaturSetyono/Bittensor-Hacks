import type { SubnetId, SubnetMeta } from "./types";

// Netuids were checked on 24 Dec 2026. Subnets get reassigned, so check taostats again before submitting.
export const SUBNETS: Record<SubnetId, SubnetMeta> = {
  synth: {
    id: "synth",
    netuid: 50,
    name: "Synth",
    sector: "prediction",
    produces: "Probabilistic price paths, percentiles and volatility for 1h and 24h",
    docs: "https://docs.synthdata.co",
    keyEnv: "SYNTH_API_KEY",
    verified: "taostats, 24 Dec 2026",
  },
  vanta: {
    id: "vanta",
    netuid: 8,
    name: "Vanta",
    sector: "prediction",
    produces: "Miner long/short/flat positions and performance across crypto, forex and equities",
    docs: "https://github.com/taoshidev/vanta-network",
    keyEnv: "VANTA_API_KEY",
    verified: "taostats, 24 Dec 2026",
  },
  numinous: {
    id: "numinous",
    netuid: 6,
    name: "Numinous",
    sector: "prediction",
    produces: "Forecasts of news events between companies, countries and groups over 30 days",
    docs: "https://api.numinouslabs.io/api/openapi.json",
    verified: "taostats, 24 Dec 2026",
  },
  bitsec: {
    id: "bitsec",
    netuid: 60,
    name: "Bitsec",
    sector: "security",
    produces: "AI agents that find high and critical vulnerabilities in Solidity",
    docs: "https://github.com/Bitsec-AI/sandbox",
    keyEnv: "VIBIT_BITSEC_WORKER_URL",
    verified: "TaoMarketCap, 24 Dec 2026",
  },
  chutes: {
    id: "chutes",
    netuid: 64,
    name: "Chutes",
    sector: "inference",
    produces: "Serverless LLM inference",
    docs: "https://chutes.ai",
    keyEnv: "CHUTES_API_KEY",
    verified: "taostats, 24 Dec 2026",
  },
  chaininsights: {
    id: "chaininsights",
    netuid: 134,
    name: "Chain Insights",
    sector: "security",
    produces: "Investigation graph of Bittensor: subnet owners, wallet flows, alpha trades, sandwich trades, address labels",
    docs: "https://github.com/chainswarm/chain-insights",
    keyEnv: "CHAIN_INSIGHTS_SIGNING_KEY",
    verified: "services.json publisher netuid 134 and Taoswap SN134 listing, 29 Dec 2026",
  },
};

export const SUBNET_LIST = Object.values(SUBNETS);

/** Mock everything unless VIBIT_DATA=live. In live mode a subnet whose key is missing still falls back to mock, and says so. */
export const dataMode = (): "mock" | "live" => (process.env.VIBIT_DATA === "live" ? "live" : "mock");

export function isLive(id: SubnetId): boolean {
  if (dataMode() !== "live") return false;
  const key = SUBNETS[id].keyEnv;
  return !key || Boolean(process.env[key]);
}
