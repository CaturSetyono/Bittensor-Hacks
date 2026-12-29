// Landing sections for the subnet market and subnet governance features. Server components that read this
// instance's data (Taoswap market data, SN134 Chain Insights, SN64 Chutes) inside a Suspense boundary.
import Link from "next/link";
import { connection } from "next/server";
import { SubnetMark } from "@/components/market/subnet-mark";
import { SubnetPriceChart } from "@/components/market/subnet-price-chart";
import { candles } from "@/lib/market/taoswap";
import { dependencyGovernance, marketOverview } from "@/lib/market/view";
import { Halftone } from "./halftone";

const display = "font-[family-name:var(--font-land)] font-light tracking-[-0.04em]";
const meta = "font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] uppercase";
const mono = "font-[family-name:var(--font-land-mono)]";
const wrap = "mx-auto max-w-[1600px] px-6 sm:px-12 lg:px-[112px]";
const TEAL = "#3f9aa8";
const LEVEL = { low: { bg: "#dcf5e5", fg: "#17804a" }, elevated: { bg: "#fdf0d5", fg: "#9a6a06" }, high: { bg: "#fde2df", fg: "#c0392b" } } as const;

const compact = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n.toFixed(n < 1 ? 4 : 1));
const pct = (n: number | null) => (n === null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);

function Head({ tag, title, intro, dark = false }: { tag: string; title: React.ReactNode; intro?: string; dark?: boolean }) {
  return (
    <>
      <hr className={dark ? "border-white/25" : "border-black/15"} />
      <p className={`${meta} mt-6 flex items-center gap-2 ${dark ? "text-white/70" : "text-[#444]"}`}>
        <span className={`size-2 rounded-full ${dark ? "bg-white" : "bg-[#111]"}`} />
        {tag}
      </p>
      <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <h2 className={`${display} text-[clamp(34px,4.4vw,64px)] leading-[1.02]`}>{title}</h2>
        {intro && <p className={`max-w-md text-[17px] leading-snug ${dark ? "text-[#a3a3a3]" : "text-[#6f6f6f]"}`}>{intro}</p>}
      </div>
    </>
  );
}

function Score({ score, level }: { score: number; level: keyof typeof LEVEL }) {
  return (
    <span className={`${mono} inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-[11px]`} style={{ background: LEVEL[level].bg, color: LEVEL[level].fg }}>
      {score}
    </span>
  );
}

/* Subnet market ------------------------------------------------------------------ */

const MARKET_POINTS = [
  ["Structural score", "Holder concentration, Nakamoto coefficient, miners, pool depth, owner cut and deregistration, as penalties from 100."],
  ["Market signal", "7 and 30 day momentum, price against its moving price, and net TAO flow into the pool, on a −100..100 scale."],
  ["Check before you buy", "Simulates the swap against the constant-product pool: price impact, pool share, slippage and the chance a limit fills. It never places an order."],
] as const;

export async function SubnetMarketSection() {
  await connection();
  const ov = await marketOverview();
  const rows = ov.rows.slice(0, 8);
  const featured = rows[0];
  const first = featured ? await candles(featured.netuid, "1h") : null;
  const high = ov.rows.filter((r) => r.level === "high").length;
  return (
    <section id="market" className={`${wrap} scroll-mt-20 py-20 lg:py-28`}>
      <Head tag="Market predictions · subnet tokens" title={<>Every subnet token,<br />scored before you buy.</>} intro={`${ov.rows.length} subnet tokens with price, pool and holders. ${high} of them score high structural risk right now.`} />
      {featured && first && (
        <div className="mt-14 rounded-2xl bg-[#f9f9f9] p-2 shadow-[0_2px_6px_#0000001f,0_30px_80px_#00000026]">
          <div className={`${meta} flex justify-between px-4 pt-2 pb-3 text-[10px] text-[#6f6f6f]`}>
            <span>Price · hourly candles, last 7 days</span>
            <span style={{ color: TEAL }}>{first.source === "live" ? "live" : "recorded"} · market data, not a subnet</span>
          </div>
          <div className="rounded-xl bg-white p-5">
            <SubnetPriceChart netuid={featured.netuid} name={featured.name} initial={first.data} height={340} theme="light" live={first.source === "live"} subnets={rows.slice(0, 6).map((r) => ({ netuid: r.netuid, name: r.name }))} />
          </div>
        </div>
      )}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.25fr)_1fr] lg:gap-16">
        <div className="overflow-hidden rounded-2xl bg-[#f9f9f9] p-2 shadow-[0_2px_6px_#0000001f,0_30px_80px_#00000026]">
          <div className={`${meta} flex justify-between px-4 pt-2 pb-3 text-[10px] text-[#6f6f6f]`}>
            <span>Top subnets by market cap</span>
            <span style={{ color: TEAL }}>{ov.source === "live" ? "live" : "recorded"} · market data, not a subnet</span>
          </div>
          <div className="rounded-xl bg-white">
            <div className={`${meta} grid grid-cols-[1.6fr_1fr_0.8fr_0.7fr] gap-3 border-b border-[#efefef] px-4 py-2.5 text-[10px] text-[#8a8a8a]`}>
              <span>Subnet</span>
              <span className="text-right">Price τ</span>
              <span className="text-right">24h</span>
              <span className="text-right">Risk</span>
            </div>
            {rows.map((r) => (
              <Link key={r.netuid} href={`/market/${r.netuid}`} className="grid grid-cols-[1.6fr_1fr_0.8fr_0.7fr] items-center gap-3 border-b border-[#f3f3f3] px-4 py-2.5 transition last:border-0 hover:bg-[#fafafa]">
                <span className="flex min-w-0 items-center gap-3">
                  <SubnetMark netuid={r.netuid} name={r.name} size="size-7" text="text-[11px]" rounded="rounded-md" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{r.name}</span>
                    <span className={`${mono} text-[10px] text-[#8a8a8a]`}>SN{r.netuid}</span>
                  </span>
                </span>
                <span className={`${mono} text-right text-[13px]`}>{r.price.toPrecision(4)}</span>
                <span className={`${mono} text-right text-[13px]`} style={{ color: (r.change24h ?? 0) >= 0 ? "#17804a" : "#c0392b" }}>
                  {pct(r.change24h)}
                </span>
                <span className="text-right">
                  <Score score={r.structural} level={r.level} />
                </span>
              </Link>
            ))}
          </div>
          <p className={`${mono} px-4 pt-3 pb-2 text-[10px] text-[#8a8a8a]`}>Total market cap τ {compact(ov.totals.marketCap)} · 24h volume τ {compact(ov.totals.volume24h)}</p>
        </div>
        <div className="flex flex-col">
          <ul className="divide-y divide-black/10 border-y border-black/10">
            {MARKET_POINTS.map(([title, body], i) => (
              <li key={title} className="flex gap-5 py-6">
                <span className={`${mono} pt-1 text-[11px] text-[#8a8a8a]`}>{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-xl font-light tracking-tight">{title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#555]">{body}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/market" className="inline-flex min-h-12 items-center rounded-lg bg-black px-6 text-[13px] font-medium text-white transition hover:bg-[#1d1d1d]">
              Open the subnet market
            </Link>
            {rows[0] && (
              <Link href={`/market/${rows[0].netuid}/trade`} className="inline-flex min-h-12 items-center rounded-lg border border-black/15 px-6 text-[13px] transition hover:border-black">
                Check a trade on {rows[0].name}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* Subnet governance -------------------------------------------------------------- */

export async function GovernanceSection() {
  await connection();
  const deps = await dependencyGovernance();
  const sandwiches = deps.reduce((n, d) => n + (d.gov.investigation?.sandwiches.length ?? 0), 0);
  const flows = deps.reduce((n, d) => n + (d.gov.investigation?.ownerFlows.length ?? 0), 0);
  const ciLive = deps.some((d) => d.gov.calls.some((c) => c.subnet === "chaininsights" && c.source === "live" && c.status === "ok"));
  return (
    <section id="governance" className="scroll-mt-20 px-2.5 sm:px-4">
      <div className={`${wrap} relative overflow-hidden rounded-2xl bg-[#0a0a0a] py-20 text-white lg:py-28`}>
        <div aria-hidden className="absolute inset-y-0 right-0 w-2/3 [mask-image:linear-gradient(to_left,black,transparent)]">
          <Halftone color={TEAL} className="opacity-30" />
        </div>
        <div className="relative">
          <Head
            dark
            tag="Security intelligence · beyond contracts"
            title={<>Who controls the subnets<br />you depend on?</>}
            intro="A subnet can be taken over through conviction locks, or drained by an owner who sells. vibit checks both, then follows the owner's money on the Chain Insights graph."
          />
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 xl:grid-cols-5">
            {deps.map(({ row, gov }) => {
              const top = gov.flags.find((f) => f.weight > 0);
              const inv = gov.investigation;
              return (
                <Link key={row.netuid} href={`/market/${row.netuid}#governance`} className="group flex flex-col gap-5 bg-[#111] p-6 transition hover:bg-[#161616]">
                  <div className="flex items-center gap-3">
                    <SubnetMark netuid={row.netuid} name={row.name} size="size-9" rounded="rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-lg font-light group-hover:underline">{row.name}</div>
                      <div className={`${mono} text-[10px] text-white/45`}>SN{row.netuid}</div>
                    </div>
                    <Score score={gov.score} level={gov.level} />
                  </div>
                  <p className="text-sm leading-relaxed text-[#bdbdbd]">{top ? top.detail : "No governance finding: the owner holds control and is not selling."}</p>
                  <dl className={`${mono} mt-auto grid grid-cols-2 gap-2 text-[10px] text-white/50`}>
                    <div>
                      <dt className="tracking-wider uppercase">Sandwiches 7d</dt>
                      <dd className="mt-1 text-sm text-white">{inv ? `${inv.sandwiches.length}${inv.sandwiches.length >= 10 ? "+" : ""}` : "—"}</dd>
                    </div>
                    <div>
                      <dt className="tracking-wider uppercase">Owner flows</dt>
                      <dd className="mt-1 text-sm text-white">{inv ? inv.ownerFlows.length : "—"}</dd>
                    </div>
                  </dl>
                </Link>
              );
            })}
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {[
              ["Takeover", "Conviction locks decide who can claim a subnet. vibit shows the king hotkey, the bar, and how close a challenger is.", "Taoswap market data"],
              ["Owner exit", "Owner trades over 30 days and large sells over 7 days, measured against the pool, so a quiet dump shows up before the chart does.", "Taoswap market data"],
              ["Follow the money", `Owner coldkeys and their labels, where owner money went, sandwich trades and the biggest net flows: at least ${sandwiches} sandwiches and ${flows} owner flows across these five.`, `SN134 Chain Insights · ${ciLive ? "live" : "recorded"}`],
            ].map(([t, b, src]) => (
              <div key={t} className="rounded-2xl border border-white/10 p-6">
                <h3 className="text-xl font-light">{t}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#a3a3a3]">{b}</p>
                <p className={`${meta} mt-5 text-[10px]`} style={{ color: TEAL }}>
                  {src}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href="/governance" className="inline-flex min-h-12 items-center rounded-lg bg-white px-6 text-[13px] font-medium text-black transition hover:bg-[#e8efff]">
              Open the governance board
            </Link>
            <span className="text-sm text-white/50">Findings explained in plain words by Chutes (SN64). Labels are facts about addresses, never accusations.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SectionFallback({ dark = false }: { dark?: boolean }) {
  return <section className={`h-[720px] ${dark ? "px-2.5 sm:px-4" : ""}`} aria-hidden />;
}
