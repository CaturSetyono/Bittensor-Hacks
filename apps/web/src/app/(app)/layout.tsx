import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { dataMode, isLive, SUBNET_LIST } from "@/lib/subnets/registry";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const mode = dataMode();
  const live = SUBNET_LIST.filter((s) => isLive(s.id)).map((s) => s.name);
  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      {/* The sidebar reads the pathname, which dynamic routes only know at request time. */}
      <Suspense fallback={<div className="h-12 shrink-0 border-b border-line bg-panel lg:h-auto lg:w-64 lg:border-r lg:border-b-0" />}>
        <Sidebar mode={mode} live={live} />
      </Suspense>
      <main className="min-h-0 min-w-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
