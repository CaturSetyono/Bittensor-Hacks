import type { Trade } from "@/lib/market/taoswap";

/** Recent swaps, newest first. Times are UTC. */
export function TradeList({ trades, split }: { trades: Trade[]; split?: boolean }) {
  if (!trades.length) return <p className="px-4 py-6 text-center text-xs text-muted">No recent trades.</p>;
  const head = (
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-4 py-1.5 text-[10px] tracking-wide text-muted uppercase">
      <span>Time</span>
      <span className="text-right">Price τ</span>
      <span className="w-16 text-right">τ</span>
    </div>
  );
  const rows = (list: Trade[]) => (
    <ul className="font-mono text-[11px] tabular-nums">
      {list.map((t, i) => (
        <li key={`${t.at}-${i}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 px-4 py-1 hover:bg-surface-2" title={`${t.side} · ${t.alpha.toFixed(3)} α · ${t.account}`}>
          <span className="text-muted">{t.at.slice(11, 19)}</span>
          <span className={`text-right ${t.side === "buy" ? "text-ok" : "text-bad"}`}>{t.price.toPrecision(6)}</span>
          <span className="w-16 text-right">{t.tao >= 100 ? t.tao.toFixed(0) : t.tao.toFixed(3)}</span>
        </li>
      ))}
    </ul>
  );
  if (!split) return <div className="py-1">{head}{rows(trades)}</div>;
  const buys = trades.filter((t) => t.side === "buy");
  const sells = trades.filter((t) => t.side === "sell");
  return (
    <div className="py-1">
      {head}
      <div className="px-4 pt-1 text-[10px] font-semibold tracking-wide text-ok uppercase">Last buys</div>
      {rows(buys.slice(0, 12))}
      <div className="px-4 pt-2 text-[10px] font-semibold tracking-wide text-bad uppercase">Last sells</div>
      {rows(sells.slice(0, 12))}
    </div>
  );
}
