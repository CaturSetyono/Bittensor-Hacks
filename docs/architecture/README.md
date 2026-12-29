# vibit architecture

Interactive diagrams of the vibit app. Open the HTML files in a browser (they are standalone, no server needed). Each one has a light/dark switch, live motion and image or SVG export.

| Diagram | What it shows |
|---|---|
| [System overview](overview.html) | The three ways in (browser, `@vibit/sdk`, `@vibit/mcp`), the Next.js services, the subnet gateway, the store, and the subnets (Synth SN50, Vanta SN8, Numinous SN6, Chutes SN64, Bitsec SN60; Chain Insights SN134 is drawn in Sector 3) |
| [Flow 1: market prediction](flow-predict.html) | `GET /api/v1/predict`: three subnet calls in parallel, call records with hashes, the market signal and the forecast snapshot used for calibration |
| [Flow 2: contract security scan](flow-scan.html) | `POST /api/v1/scan` with the Bitsec worker: async job, subprocess agent, polling, Chutes summary, and the heuristic fallback |
| [Flow 3: daily cron and agents](flow-agents.html) | `/api/cron/watch`: watchlist alerts, the four rule-based agents in parallel, then the vibit coordinator briefing |
| [Sector 1: market prediction](sector-market-prediction.html) | Which subnet feeds which feature: Synth, Vanta and Numinous through the gateway into the forecast fan, miner consensus and event radar, then position risk, calibration and the market signal, and the agents (atlas, nimbus, lumen) and watchlist alerts that use them. Marks live/mock status and what is missing |
| [Sector 2: security intelligence](sector-security-intelligence.html) | Contract scans: Bitsec worker or heuristic rules, the scan report, security score, Chutes summary, contract Risk Brief, quill (Security Auditor) and contract watch. Marks status and what is missing |
| [Sector 3: subnet governance](sector-subnet-governance.html) | Takeover and owner-exit risk of a subnet: Taoswap market data (not a subnet) and SN134 Chain Insights reads (owners, flows, sandwiches) into the governance score, the Chutes explanation, quill, the governance board and coldkey risk cards |

The diagrams show the code as it is in this repo. By default (`VIBIT_DATA=mock`) every subnet returns fixture data; a subnet is live only with `VIBIT_DATA=live` and its key (Numinous needs no key).

## Editing

The sources are in [`src/`](src/). After changing one, rebuild it with the archify CLI from the repo root, for example:

```bash
node <archify>/bin/archify.mjs finalize sequence docs/architecture/src/predict.sequence.json docs/architecture/flow-predict.html --quality showcase
node <archify>/bin/archify.mjs finalize dataflow docs/architecture/src/sector-market.dataflow.json docs/architecture/sector-market-prediction.html --quality showcase
```

`receipts/` holds the validation and browser-check receipts of the last build.
