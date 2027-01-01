# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Workspaces

- `apps/web` (`@vibit/web`): Next.js 16 app with the UI, `/api/v1/*`, the MCP endpoint `/api/mcp` and the watch cron `/api/cron/watch`. Read `apps/web/AGENTS.md` first: this Next.js version differs from what you were trained on, and its docs live in `node_modules/next/dist/docs/`.
- `packages/sdk` (`@vibit/sdk`): typed client for `/api/v1`, no dependencies. Accepts a custom `fetch` (for x402).
- `packages/mcp` (`@vibit/mcp`): stdio MCP bridge that forwards every message to `/api/mcp` (`node packages/mcp/dist/cli.js`, `VIBIT_BASE_URL`).
- `workers/bitsec`: Python (standard library only) HTTP worker that runs a Bitsec agent's `agent_main` in a subprocess. Not a pnpm workspace.

The web app does not depend on the packages, so `pnpm --filter @vibit/web build` needs no prior package build.

## Commands

Tests run under **Bun**.

- All web tests: `pnpm --filter @vibit/web test`. This runs a fixed list of files, so a new `*.test.ts` file must also be added to the `test` script in `apps/web/package.json`.
- One web test: `cd apps/web && bun src/lib/risk/score.test.ts` (plain `bun <file>` with `node:assert`, not `bun test`).
- Package tests: `pnpm --filter @vibit/{sdk,mcp} test` (`bun test`).
- Worker test: `python3 -I workers/bitsec/test_worker.py` (uses `fake_agent.py`).
- Smoke test against a running server: `VIBIT_BASE_URL=http://localhost:3000 pnpm smoke` (`-- --live` fails while any subnet is mock).
- Docs check: `pnpm check:links`.
- Web env: `cp apps/web/.env.example apps/web/.env.local`. `VIBIT_DATA=mock` (the default) needs no keys.

CI runs `install --frozen-lockfile → lint → build → check:links` plus the commit-policy job.

## Architecture

Scope: only the UI design and the `@vibit/sdk` / `@vibit/mcp` package names and patterns come from the earlier x407 project (see `docs/PRE-EXISTING-WORK.md`). The x407 contracts, solver, credit layer and Hedera/ENS code were removed. The Hedera/ENS skills in `.claude/skills` belong to that removed code.

Request flow: page or route → `lib/service.ts` (asset view, position, events, Risk Brief) → `lib/subnets/<subnet>.ts` adapters → `recordCall`.

- **Adapters** (`lib/subnets/`): `synth` (SN50), `vanta` (SN8), `numinous` (SN6), `bitsec` (SN60, via the worker), `chutes` (SN64), `chaininsights` (SN134, Cypher over MCP; every request is signed by `cia-proof.ts` with `CHAIN_INSIGHTS_SIGNING_KEY`, a throwaway EVM key for the free 1,250 units a day; a SubnetTrade read spans at most 7 days). Each has a live and a mock path. A subnet is live only when `VIBIT_DATA=live` and its key env (in `registry.ts`) is set; `isLive(id)` decides. Put new I/O behind an adapter so mock mode keeps working. Numinous rejects `limit` above 200.
- **Provenance**: every subnet call goes through `recordCall` (`lib/subnets/call.ts`), which times it, retries reads once (`retry: false` for submits), hashes input and output with SHA-256, and stores a `CallRecord`. Results return as `{data, call}`, and the UI and API pass `calls` along. `memo()` caches results for a few minutes (keeping the original call id) so page views do not spend Synth credits.
- **Store** (`lib/store.ts`): in-memory on `globalThis`, optionally persisted to `VIBIT_STORE_FILE`. Holds calls, scans, forecast snapshots (for calibration), the watchlist and alerts.
- **Risk** (`lib/risk/`): `score.ts` (combined signal: Synth 0.5, Vanta 0.3, events 0.2, renormalised over the parts present; security score; risk level), `position.ts` (liquidation probability by the reflection approximation, VaR), `calibration.ts` (settles a forecast with the spot of a later snapshot near its due time), `quantiles.ts`.
- **Security** (`lib/security/`): `scan.ts` uses the Bitsec worker when available, otherwise `heuristic.ts` rules (recorded as source `mock`, operation `heuristic_scan`, and labeled "not a subnet" in the UI). Summaries come from Chutes with a template fallback.
- **Subnet market** (`lib/market/`): `taoswap.ts` reads subnet token data (prices, pools, holders, candles, trades, identity logos) from the public Taoswap API. Taoswap is not a subnet, so these reads skip `recordCall` and the UI labels them "market data, not a subnet". Live when `VIBIT_DATA=live`; otherwise, and whenever a live read fails, it uses the last good result or the fixtures in `lib/market/fixtures`. `risk.ts` has the structural score (penalties from 100), the market signal, and the pre-trade check (constant-product swap against the pool, plus limit fill chance by the reflection principle). Pages: `/market`, `/market/[netuid]`, `/market/[netuid]/trade` (a risk check, never an order). Charts: `components/ui/market-chart.tsx` (SVG candles/area with volume; theme from `--mc-*` variables, `theme="light"` on the landing) wrapped by `components/market/subnet-price-chart.tsx` (candle sizes fetched from `/api/v1/market/[netuid]/candles`). Logos go through `/api/v1/market/[netuid]/logo` so the CSP stays `img-src 'self'`. `governance.ts` scores takeover risk (conviction locks: the "king" hotkey takes ownership once the bar is cleared), owner trades over 30 days and large sells over 7 days; `/governance` lists every subnet weakest first, and agent quill gives a verdict on the five subnets vibit depends on. `governance()` adds the SN134 investigation (owner labels and flows, sandwiches, net flows; recorded calls in `calls`) to the score, and `explain.ts` has Chutes explain governance and trade checks (template fallback, memoised 30 min). Coldkey risk cards: `/governance/account/[coldkey]` and `/api/v1/account/[coldkey]`. Every Taoswap request goes through `http.ts` (4 in flight, one retry on 429).
- **Studio** (`/studio?netuid=&res=`): charting workspace for subnet tokens. `lib/studio/indicators.ts` (SMA, EMA, RSI, Bollinger, MACD, VWAP, crossovers; outputs keep the input length with nulls) and `lib/studio/script.ts` (vibit script: tokenizer, parser and interpreter for a small indicator language with `plot`, `histogram`, `hline`, `signal`; never `eval`, hard limits on size and window; subnet scores readable as `subnet.<key>`, supplied by the page). `lib/studio/analysis.ts` reads the chart: technical rating (7 moving averages and 5 oscillators vote bull/bear, two groups weighted equally), trend/momentum/volatility/volume badges, candle patterns (engulfing, hammer, shooting star; bars under half the average range ignored), swing support/resistance and Heikin Ashi. UI in `components/studio/` (`studio-chart.tsx`: multi-pane SVG with trend cloud, band fills, trend background, S/R, pattern and signal marks, pan, zoom, crosshair and bar card; `rating-gauge.tsx`). Signals are chart marks, never orders.
- **Agents** (`lib/agents.ts`): `AGENTS` defines five agents (rules in plain text, subnets used). `runAgent` applies deterministic rules through the service layer and stores an `AgentRun` (decisions with tone ok/warn/bad/neutral, summary, call ids); `runAll` runs the coordinator `vibit` last because it reads the others' latest runs. Pages call `ensureFresh()`, which reruns everything only when a run is older than 30 minutes. UI: `agents-console.tsx` (canvas + inspector, design from the earlier x407 network view); mascots in `public/mascots`.
- **MCP** (`lib/mcp.ts`): JSON-RPC tool list and handlers; `/api/mcp` and the `/mcp` page both read `TOOLS`. REST docs come from `lib/docs.ts` (shared by `/mcp`, `/llms.txt` and `/api/v1/openapi.json`).
- Next.js: `cacheComponents` is on. Pages read request-time data inside `<Suspense>` after `await connection()`. The sidebar uses `usePathname`, so the `(app)` layout wraps it in `<Suspense>`. Keep `Date.now()` out of render; put it in a lib helper.
- The CSP (`lib/security/csp.ts`) allows `connect-src 'self'` only: client components call this app's `/api/v1`, never a subnet host.

## Hackathon docs

`docs/SUBMISSION.md` (form draft, subnet table, judging weights) and `docs/PRE-EXISTING-WORK.md` must stay accurate. Mark a subnet integration as done only once it works live in the demo. `[MENUNGGU]` marks items waiting on the team.
