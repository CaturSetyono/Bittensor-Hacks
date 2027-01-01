# vibit

Project for the [2026 Bittensor Global Hackathon](https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon), **Track 3: Build with Bittensor Subnets**. It covers two sectors: **security intelligence** and **market predictions**.

vibit reads price forecasts (Synth SN50), trader positioning (Vanta SN8) and event probabilities (Numinous SN6), audits Solidity with Bitsec (SN60) agents, investigates subnet owners and money flows on the Chain Insights (SN134) graph, writes summaries and explanations with Chutes (SN64), and combines them into a Risk Brief for people and agents. Every number links to a provenance record of the subnet call that produced it.

> Status: in development. Every feature runs in mock mode. Numinous runs live (it needs no key). Synth, Vanta and Chutes need keys, and Bitsec needs a worker with a real agent; until then those subnets run on recorded or simulated data, labeled "mock" in the UI. See [docs/SUBMISSION.md](docs/SUBMISSION.md).

## Features

- **Predict** (`/predict/[asset]`): Synth forecast fan with implied volatility, Vanta miner long/short consensus, macro event pressure, a combined −100…+100 signal with its breakdown, a position risk simulator (liquidation probability, 95% VaR) and a calibration record.
- **Events** (`/events`): Numinous event forecasts grouped by statement, with an entity filter and a conflict-only view.
- **Security** (`/security`): paste or upload Solidity. A Bitsec worker audits it (offline heuristic rules when no worker is configured, labeled as such), Chutes summarizes the findings, and repeat scans of the same name show new and fixed findings.
- **Subnet market** (`/market`): every subnet token with price, pool, holders, emissions, a structural risk score and a market signal; candles and recent trades per subnet; `/market/[netuid]/trade` checks the risk of a buy or sell (price impact, pool share, limit fill chance) and never places an order. Market data comes from the public Taoswap API, which is not a subnet.
- **Studio** (`/studio`): a charting workspace for subnet tokens: a bullish/bearish technical rating gauge, trend, momentum, volatility and volume badges, candle patterns, support and resistance, a trend cloud, Heikin Ashi, toolbar indicators (EMA, SMA, Bollinger, VWAP, RSI, MACD) and vibit script, a small indicator language whose scripts can also read the subnet's structural, governance and SN134 figures (`subnet.governance`, `subnet.sandwiches`). Signals mark the chart; nothing places an order.
- **Subnet governance** (`/governance`): takeover risk from conviction locks, owner selling and large sells, plus a Chain Insights (SN134) investigation of owner coldkeys, where owner money went, sandwich trades and the biggest net flows, explained by Chutes. `/governance/account/[coldkey]` gives a risk card for any coldkey.
- **Agents** (`/agents`): five agents shown as a network over the subnets they read. atlas (market forecaster), nimbus (position guardian), lumen (event analyst) and quill (security auditor: contract scans plus the governance of the subnets vibit runs on, with Chain Insights SN134) apply written rules to subnet data; vibit (coordinator) turns their flagged decisions into one briefing with Chutes. Each run is stored with its subnet calls, can be triggered from the UI, the API or MCP, and runs from the cron.
- **Risk Brief** (`/brief/[target]`): for an asset, a scan id or an entity.
- **Watchlist** (`/watchlist`): alerts on volatility, signal, events or a finished scan; checked by `/api/cron/watch`.
- **Provenance** (`/ledger`) and **Subnets** (`/subnets`): every call with SHA-256 hashes of input and output, latency and cost; live/mock status and 24h health per subnet.
- **For agents**: REST under `/api/v1` (OpenAPI at `/api/v1/openapi.json`), MCP at `/api/mcp`, `/llms.txt`, the `@vibit/sdk` client and the `@vibit/mcp` stdio bridge.

## Pre-existing work

vibit reuses parts of an earlier project, x407, built for ETHGlobal Agentic Markets (4–7 Dec 2026). The parts reused are its UI design and the `@vibit/sdk` and `@vibit/mcp` packages. Everything else is new for this hackathon. Details: [docs/PRE-EXISTING-WORK.md](docs/PRE-EXISTING-WORK.md).

Architecture diagrams and request flows: [docs/architecture](docs/architecture/README.md).

## Setup

Requirements: Node.js 22+, pnpm 10+, Bun 1.x.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev            # http://localhost:3000
```

Checks: `pnpm lint`, `pnpm build`, `pnpm check:links`, `pnpm --filter @vibit/web test`, `pnpm --filter @vibit/sdk test`, `pnpm --filter @vibit/mcp test`, `python3 -I workers/bitsec/test_worker.py`. Against a running server: `VIBIT_BASE_URL=http://localhost:3000 pnpm smoke` (add `-- --live` to fail while any subnet is mock).

Live data: set `VIBIT_DATA=live` and the keys in `apps/web/.env.example`. A subnet without its key stays in mock mode.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | Next.js app: the UI and the API routes |
| `apps/web/src/lib/subnets` | One adapter per subnet, each with a live and a mock path, and the call recorder |
| `apps/web/src/lib/risk`, `lib/security` | Signal, position risk, calibration; heuristic rules and the scan flow |
| `packages/sdk` | `@vibit/sdk`, typed client for `/api/v1` (rewritten from the earlier package) |
| `packages/mcp` | `@vibit/mcp`, stdio MCP bridge to `/api/mcp` (rewritten from the earlier package) |
| `workers/bitsec` | Python worker that runs a Bitsec agent (standard library only) |

## License

MIT
