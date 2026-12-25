import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgentsConsole } from "@/components/agents-console";
import { Loading } from "@/components/loading";
import { isAgentId } from "@/lib/agents";

export default function AgentPage(props: PageProps<"/agents/[id]">) {
  return (
    <Suspense fallback={<Loading rows={3} label="Running agents" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAgentId(id)) notFound();
  return <AgentsConsole id={id} />;
}
