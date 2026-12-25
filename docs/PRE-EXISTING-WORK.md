# Pre-existing work disclosure (draft)

This disclosure is for the [2026 Bittensor Global Hackathon](https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon), Track 3: Build with Bittensor Subnets. The rules allow pre-existing work "only with clear disclosure in your README and submission form", and judges score only what was built during the hackathon. The team must review this text and copy it into the form.

## Source

The reused parts come from **x407**, a credit and barter project for AI agents on Hedera testnet and ENS Sepolia. It was built for **ETHGlobal Agentic Markets** (4–7 Dec 2026) and extended until 24 Dec 2026. On 24 Dec 2026 this repository was renamed from x407 to vibit.

Award outcome at ETHGlobal Agentic Markets: [MENUNGGU: konfirmasi tim]. The Bittensor rules exclude projects that already won an award unless they have "substantial new development". The scope here is different (security intelligence and market predictions on Bittensor), but the team should confirm this with the organizers if the earlier project won.

## What is reused

| Part | Location | Notes |
|---|---|---|
| UI design: components, layout, styling, `PixelText` wordmark, visual style, agent mascots, the ASCII mascot picker and the pan/zoom network canvas with an inspector panel | `apps/web/src/components`, `apps/web/src/app` | Changes for the new features are new work. |
| `@vibit/sdk` | `packages/sdk` | Name and package setup kept. The code was rewritten on 24 Dec 2026 as a client for the new API; the x407 voucher and credit code was removed. |
| `@vibit/mcp` | `packages/mcp` | The stdio-to-HTTP proxy pattern kept. Rewritten on 24 Dec 2026 to forward the new tools; the x407 signing tools were removed. |

The earlier product (barter circle, Hedera contracts, ENS credit bureau and everything built on them) is not part of this submission. Its code was removed from the repository on 24 Dec 2026; backups are kept outside the repository.

## New work for this hackathon

All Bittensor subnet integrations, the security intelligence and market prediction features, and the changes made to the reused parts. [MENUNGGU: daftar commit dan file setelah pekerjaan dimulai]. Mark the first hackathon commit clearly, for example with a tag.
