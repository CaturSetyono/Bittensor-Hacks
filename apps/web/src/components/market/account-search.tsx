"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const SS58 = /^5[1-9A-HJ-NP-Za-km-z]{47}$/;

/** Opens the Chain Insights (SN134) risk card of a coldkey. */
export function AccountSearch() {
  const router = useRouter();
  const [v, setV] = useState("");
  const key = v.trim();
  const ok = SS58.test(key);
  return (
    <form
      className="flex flex-col gap-2 p-4 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) router.push(`/governance/account/${key}`);
      }}
    >
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Coldkey, e.g. 5CedZq…" aria-label="Coldkey" spellCheck={false} className="h-10 flex-1 rounded-lg border border-line bg-surface px-3 font-mono text-xs outline-none focus:border-edge" />
      <button disabled={!ok} className="h-10 rounded-lg bg-fg px-4 text-sm font-semibold text-panel transition hover:opacity-90 disabled:opacity-40">
        Check coldkey
      </button>
    </form>
  );
}
