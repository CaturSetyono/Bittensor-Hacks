import { Body, PageHead, Panel } from "@/components/ui";
import { ENDPOINTS } from "@/lib/docs";
import { TOOLS } from "@/lib/mcp";

const code = "overflow-x-auto rounded-lg bg-surface-2 p-3 font-code text-xs leading-5";

export default function McpPage() {
  return (
    <>
      <PageHead title="MCP & API" sub="Everything in the app is also available to agents: an MCP server, a REST API and a typed TypeScript client. Responses carry provenance records of the subnet calls behind them." />
      <Body>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="MCP over HTTP" sub="JSON-RPC 2.0, POST /api/mcp">
            <div className="space-y-3 p-4 text-sm">
              <pre className={code}>{`curl -s -X POST $VIBIT/api/mcp \\
  -H 'content-type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"risk_brief","arguments":{"target":"BTC"}}}'`}</pre>
            </div>
          </Panel>
          <Panel title="MCP over stdio" sub="For Claude Desktop, Cursor and other MCP clients">
            <div className="space-y-3 p-4 text-sm">
              <pre className={code}>{`pnpm --filter @vibit/mcp build
{
  "mcpServers": {
    "vibit": {
      "command": "node",
      "args": ["packages/mcp/dist/cli.js"],
      "env": { "VIBIT_BASE_URL": "http://localhost:3000" }
    }
  }
}`}</pre>
            </div>
          </Panel>
        </div>

        <Panel title={`MCP tools (${TOOLS.length})`}>
          <ul className="divide-y divide-line">
            {TOOLS.map((t) => (
              <li key={t.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr]">
                <code className="font-code text-sm font-medium">{t.name}</code>
                <div className="space-y-1">
                  <p className="text-sm text-muted">{t.description}</p>
                  <p className="font-code text-[11px] text-muted">args: {Object.keys((t.inputSchema.properties as Record<string, unknown>) ?? {}).join(", ") || "none"}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="REST API" sub="OpenAPI: /api/v1/openapi.json · plain-text summary: /llms.txt">
          <ul className="divide-y divide-line">
            {ENDPOINTS.map((e) => (
              <li key={e.method + e.path} className="grid gap-1 px-4 py-3 sm:grid-cols-[18rem_1fr]">
                <code className="font-code text-xs">
                  <span className="font-semibold">{e.method}</span> {e.path}
                </code>
                <div className="space-y-1 text-sm">
                  <p className="text-muted">{e.summary}</p>
                  {e.params && <p className="font-code text-[11px] text-muted">?{e.params}</p>}
                  {e.body && <p className="font-code text-[11px] break-all text-muted">{e.body}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="TypeScript client" sub="@vibit/sdk">
          <pre className={`${code} m-4`}>{`import { createClient } from "@vibit/sdk";

const vibit = createClient({ baseUrl: process.env.VIBIT_BASE_URL });
const brief = await vibit.brief("ETH");
const scan = await vibit.waitForScan((await vibit.scan(files, "Vault")).id);`}</pre>
        </Panel>
      </Body>
    </>
  );
}
