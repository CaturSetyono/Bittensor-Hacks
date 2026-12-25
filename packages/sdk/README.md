# @vibit/sdk

Typed client for the vibit REST API (`/api/v1`). It has no dependencies.

```ts
import { createClient } from "@vibit/sdk";

const vibit = createClient({ baseUrl: "http://localhost:3000" });
const btc = await vibit.predict("BTC", "24h");
console.log(btc.signal.score, btc.forecast?.volatility);

const scan = await vibit.scan([{ path: "Vault.sol", content: source }], "Vault");
const done = await vibit.waitForScan(scan.id);
console.log(done.findings.map((f) => f.severity));
```

Every response that uses a subnet includes `calls`: provenance records with the subnet, the operation, whether the data was live or mock, and SHA-256 hashes of the input and output.

To pay per call over x402, pass a payment-aware `fetch` such as `wrapFetchWithPayment` from `@x402/fetch`. The server does not charge yet.
