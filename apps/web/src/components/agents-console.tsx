import { connection } from "next/server";
import { AgentCanvas } from "./agent-canvas";
import { AgentInspector } from "./agent-inspector";
import { RunAllButton } from "./run-all-button";
import { Chip, TopBar } from "./ui";
import { AGENTS, agentDef, ensureFresh, type AgentId } from "@/lib/agents";
import { store } from "@/lib/store";
import { dataMode, SUBNET_LIST } from "@/lib/subnets/registry";
import type { CallRecord } from "@/lib/subnets/types";

export async function AgentsConsole({ id }: { id: AgentId }) {
  await connection();
  const runs = await ensureFresh();
  const def = agentDef(id)!;
  const run = runs[id] ?? null;
  const [history, calls] = await Promise.all([
    store.agentRuns({ agent: id, limit: 8 }),
    Promise.all((run?.callIds ?? []).slice(0, 40).map((c) => store.call(c))).then((l) => l.filter((c): c is CallRecord => Boolean(c))),
  ]);
  const flagged = Object.values(runs).reduce((n, r) => n + (r?.decisions.filter((d) => d.tone === "bad" || d.tone === "warn").length ?? 0), 0);
  return (
    <div className="flex min-h-full flex-col xl:h-full">
      <TopBar crumbs={["vibit", "Agents", def.name]}>
        <Chip>{AGENTS.length} agents</Chip>
        <Chip>{SUBNET_LIST.length} subnets</Chip>
        <Chip>{flagged} flagged</Chip>
        <Chip>data: {dataMode()}</Chip>
        <RunAllButton />
      </TopBar>
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <AgentCanvas agents={AGENTS} runs={runs} subnets={SUBNET_LIST} selected={id} />
        <AgentInspector agent={def} run={run} history={history} calls={calls} />
      </div>
    </div>
  );
}
