import { Suspense } from "react";
import { AgentsConsole } from "@/components/agents-console";
import { Loading } from "@/components/loading";

export default function AgentsPage() {
  return (
    <Suspense fallback={<Loading rows={3} label="Running agents" />}>
      <AgentsConsole id="vibit" />
    </Suspense>
  );
}
