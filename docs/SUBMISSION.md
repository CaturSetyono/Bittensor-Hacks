# Bittensor Global Hackathon submission

Draft for the HackQuest form of the [2026 Bittensor Global Hackathon](https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon). Items marked [MENUNGGU] need a team decision or a result that does not exist yet. Nothing here claims a subnet integration that has not been built and shown.

## Event facts

| | |
|---|---|
| **Host** | Federation, on HackQuest (online) |
| **Track** | Track 3: Build with Bittensor Subnets |
| **Submission deadline** | 19 Jan 2027, 15:59 (UTC+8). The rules also say 23:59; we plan for the earlier time. |
| **Winners announced** | 23 Jan 2027 |
| **Team** | 1 to 5 members, one project per person. The roster locks at the deadline. [MENUNGGU: anggota tim] |
| **Pre-existing work** | Allowed only with clear disclosure in the README and the form. Judges score only work built during the hackathon. See [PRE-EXISTING-WORK.md](PRE-EXISTING-WORK.md). |

## What the form asks for

1. Project overview and track: name, a short description, and Track 3.
2. An open-source GitHub repository with clear setup instructions and technical docs, plus a working prototype.
3. A demo video or live walkthrough of the core features. No length limit is given; see [VIDEO-SCRIPT.md](VIDEO-SCRIPT.md).
4. A short pitch deck or written summary that covers go-to-market. [MENUNGGU]
5. Track 1 asks for a testnet netuid. That does not apply to Track 3.

## Form text (draft)

### Short description

[MENUNGGU: satu kalimat, setelah fitur security intelligence dan market predictions dipastikan]

### Project description

[MENUNGGU]. Two sectors: **security intelligence** and **market predictions**, both built on outputs from Bittensor subnets. Only list what is built and shown in the demo.

### How it's made

[MENUNGGU]. The app reuses the UI design, `@vibit/sdk` and `@vibit/mcp` from earlier work (see [PRE-EXISTING-WORK.md](PRE-EXISTING-WORK.md)). Subnet integrations sit behind adapters in `apps/web/src/lib/subnets`, with a mock mode and a live mode.

## Subnet integrations

The status column shows what has been built and shown. Netuids come from taostats and TaoMarketCap as of 24 Dec 2026; check them again before submitting. Several models or endpoints from one subnet count as one integration.

| Sector | Subnet | Used for | Access | Status |
|---|---|---|---|---|
| Prediction | SN50 Synth | Price paths, volatility and percentile bands (1h and 24h) for BTC, ETH, SOL, XRP, HYPE, gold, oil and tokenized equities | REST, paid API key | Adapter built and tested against the documented response shape; runs on simulated data. Key [MENUNGGU]. The API returned 404 on 24 Dec. |
| Prediction | SN8 Vanta (Taoshi) | Long/short consensus from miners across crypto (including HBAR), forex, equities and commodities | Validator REST, API key | Adapter built and tested; runs on simulated data. Key [MENUNGGU]. |
| Prediction | SN6 Numinous | Forecasts of news events for companies and sectors | REST, free, no key | Live in the app (no key). Mock mode uses a fixture recorded on 24 Dec. |
| Security | SN60 Bitsec | Solidity vulnerability scans | Open-source agent (Docker + Python) | Worker (`workers/bitsec`) and adapter built; tested end to end with a stand-in agent only. Real agent and host [MENUNGGU]. |
| Inference | SN64 Chutes | LLM inference: scan summaries, Risk Brief narratives, plain-language explanations of governance findings and pre-trade checks, and the Bitsec agent | REST, API key | Adapter built; falls back to template text without a key. Key [MENUNGGU]. |
| Security | SN134 Chain Insights | Subnet governance investigation on the `bittensor` graph: owner coldkeys and their labels, where owner money went, owner alpha trades, sandwich trades, biggest net flows; coldkey risk cards (`/governance/account/…`) | MCP (`graph_query_batch`), free tier: 1,250 units a day for any EVM signing key, no funds or sign-up | Adapter built. Live reads ran on 29 Dec (five subnets, 398 units); mock mode uses that recording. Live in the app once `CHAIN_INSIGHTS_SIGNING_KEY` is set on the deploy [MENUNGGU]. |
| Security (backup) | SN32 It's AI | AI-text check on listings and agent profiles | REST, Enterprise key | Backup |

Market data (subnet token prices, pools, holders, conviction locks, trades) comes from the public Taoswap API. Taoswap is not a subnet, so it is not counted here, and the UI labels it "market data, not a subnet".

Bonus from the rules: 2 subnets +3, 3 subnets +6, 4 subnets +8, 5 or more +10. Integrations must be "functional, demonstrable, and contribute meaningfully".

## Judging criteria (Track 3) and where we answer them

| Criterion | Weight | Evidence |
|---|---|---|
| Product relevance and utility | 20% | [MENUNGGU] |
| Effective use of Bittensor subnets | 20% | The subnet table above, plus a record of each subnet call [MENUNGGU] |
| Creativity and innovation | 15% | [MENUNGGU] |
| Technical execution and reliability | 15% | Tests and the live demo [MENUNGGU] |
| Product design and user experience | 10% | [MENUNGGU] |
| Competitive advantage | 10% | [MENUNGGU] |
| Growth and commercialization potential | 10% | Go-to-market summary [MENUNGGU] |
| Bonus: multiple subnets | up to +10 | Count of working integrations [MENUNGGU] |

## Links

- Repository: [MENUNGGU: URL publik]
- Live demo: [MENUNGGU]
- Demo video: [MENUNGGU]
- Pitch / go-to-market: [MENUNGGU]

## Checks before submitting

- Confirm the team roster and that every member is 18 or older and eligible under local law and sanctions.
- Put the pre-existing-work disclosure (reused UI design, `@vibit/sdk`, `@vibit/mcp`) in the README and the form. Confirm whether x407 won any award at ETHGlobal Agentic Markets, because awarded projects need "substantial new development".
- Only list subnets whose integration works in the demo.
- Check the netuids again on taostats.
- Prepare a wallet address for USDC payout and the KYC/sanctions check.
