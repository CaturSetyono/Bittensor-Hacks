import { ENDPOINTS } from "@/lib/docs";
import { TOOLS } from "@/lib/mcp";
import { SUBNET_LIST } from "@/lib/subnets/registry";

export function GET() {
  const text = `# vibit

> Risk intelligence from Bittensor subnets: price forecasts, trader positioning, event probabilities and smart contract security checks, combined into a Risk Brief. Every subnet-backed response includes provenance records (subnet, operation, live or mock, SHA-256 of input and output).

## Subnets
${SUBNET_LIST.map((s) => `- SN${s.netuid} ${s.name} (${s.sector}): ${s.produces}`).join("\n")}

## REST API
${ENDPOINTS.map((e) => `- ${e.method} ${e.path}: ${e.summary}${e.params ? ` Query: ${e.params}.` : ""}${e.body ? ` Body: ${e.body}` : ""}`).join("\n")}
- OpenAPI: /api/v1/openapi.json

## MCP
POST /api/mcp (JSON-RPC 2.0). Tools:
${TOOLS.map((t) => `- ${t.name}: ${t.description}`).join("\n")}

## Notes
- Information, not financial advice or a security audit.
- Errors are JSON {"error": "..."} with status 400 (bad input), 429 (rate limit) or 502 (subnet call failed).
`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
