"use client";

import { useState } from "react";

const HUES = [218, 262, 190, 152, 28, 336, 46, 280, 6, 172];

/** The subnet's own logo from its on-chain identity; a monogram when it has none or it fails to load. */
export function SubnetMark({ netuid, name, size = "size-8", text = "text-[13px]", rounded = "rounded-lg" }: { netuid: number; name: string; size?: string; text?: string; rounded?: string }) {
  const [failed, setFailed] = useState(false);
  const h = HUES[netuid % HUES.length];
  const letter = (name.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "S").toUpperCase();
  return (
    <span aria-hidden className={`relative grid ${size} shrink-0 place-items-center overflow-hidden ${rounded} font-mono ${text} font-semibold text-white`} style={failed ? { background: `linear-gradient(135deg, hsl(${h} 70% 52%), hsl(${(h + 40) % 360} 65% 38%))` } : { background: "var(--surface)" }}>
      {failed ? (
        letter
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- small proxied logo; next/image adds nothing here
        <img src={`/api/v1/market/${netuid}/logo`} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="size-full object-cover" />
      )}
    </span>
  );
}
