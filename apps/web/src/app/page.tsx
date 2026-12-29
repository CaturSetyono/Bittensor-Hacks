import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgentAvatar } from "@/components/agent-canvas";
import { LandingAgents } from "@/components/landing-agents";
import { Halftone } from "@/components/landing/halftone";
import { Comparison, Developers, HowItWorks, StatsFallback, StatsStrip, UseCases } from "@/components/landing/sections";
import { BlindSpot, type SpotCall, type SpotTier } from "@/components/landing/blind-spot";
import { GovernanceSection, SectionFallback, SubnetMarketSection } from "@/components/landing/market-sections";
import { PixelText } from "@/components/pixel-text";
import { AGENTS } from "@/lib/agents";
import { securityScore } from "@/lib/risk/score";
import { assetView } from "@/lib/service";
import { store } from "@/lib/store";
import { dataMode, isLive, SUBNET_LIST } from "@/lib/subnets/registry";

const sans = Geist({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--font-land" });
const mono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-land-mono" });

const display = "font-[family-name:var(--font-land)] font-light tracking-[-0.04em]";
const meta = "font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] uppercase";
const btnLight = "inline-flex min-h-12 items-center rounded-lg bg-white px-6 text-[13px] font-medium text-black transition hover:bg-[#e8efff]";
const btnGhost = "inline-flex min-h-12 items-center rounded-lg border border-white/30 px-6 text-[13px] text-white transition hover:border-white";

const FAQ: { q: string; a: string }[] = [
  { q: "What is vibit?", a: "A risk tool for traders and AI agents. It reads forecasts, positioning, event probabilities and contract audits from Bittensor subnets and turns them into one Risk Brief, a set of agent decisions and an API." },
  { q: "Which subnets does it use?", a: "Synth (SN50) for price forecasts, Vanta (SN8) for miner positioning, Numinous (SN6) for event forecasts, Bitsec (SN60) for Solidity audits, Chain Insights (SN134) for on-chain investigations of subnet owners and wallets, and Chutes (SN64) for the written summaries and explanations." },
  { q: "Where does the subnet market data come from?", a: "Prices, pools, holders, conviction locks and trades of subnet tokens come from the public Taoswap API. Taoswap is not a subnet, so vibit labels it market data and does not count it as a subnet integration. The trade page checks risk only; vibit never holds keys or places orders." },
  { q: "What does the governance check look for?", a: "Whether someone can take a subnet over through conviction locks, whether its owner is selling, and who is exiting. Chain Insights (SN134) adds the owner coldkeys and their labels, where owner money went, and sandwich trades on the pool. Labels describe addresses, not intent." },
  { q: "Is the data live?", a: "Each subnet runs live once its key is configured; until then it runs on recorded or simulated data and is labelled mock everywhere it appears. The Subnets page shows which is which." },
  { q: "Is this financial advice or a security audit?", a: "No. Forecasts can be wrong, and a scan without findings does not mean a contract is safe. vibit shows where each number came from so you can judge it yourself." },
  { q: "How do agents use it?", a: "Through the MCP server at /api/mcp (or the @vibit/mcp stdio bridge), the REST API under /api/v1, or the typed @vibit/sdk client. A plain-text summary is at /llms.txt." },
  { q: "What do the five vibit agents do?", a: "atlas sets a risk stance per asset, nimbus watches leveraged positions, lumen tracks conflict events, quill gives contracts and the subnets vibit runs on a verdict, and vibit writes one briefing from everything they flagged. Each decision cites its rule and its subnet calls." },
];

export default function Landing() {
  const agents = AGENTS.map((a) => ({ id: a.id, name: a.name, role: a.role, subnets: a.subnets }));
  const ticker = [...SUBNET_LIST, ...SUBNET_LIST];
  return (
    <div className={`${sans.variable} ${mono.variable} min-h-dvh bg-white font-[family-name:var(--font-land)] text-[#111]`}>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="vibit home" className="flex items-center gap-2.5">
            <PixelText text="VIBIT" className="h-5" />
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-[#444] md:flex">
            <a href="#how" className="hover:text-black">
              How it works
            </a>
            <a href="#agents" className="hover:text-black">
              Agents
            </a>
            <a href="#market" className="hover:text-black">
              Market
            </a>
            <a href="#governance" className="hover:text-black">
              Governance
            </a>
            <a href="#subnets" className="hover:text-black">
              Subnets
            </a>
            <a href="#developers" className="hover:text-black">
              Developers
            </a>
            <a href="#faq" className="hover:text-black">
              FAQ
            </a>
          </nav>
          <Link href="/dashboard" className="inline-flex h-9 items-center rounded-lg bg-black px-4 text-[13px] font-medium text-white hover:bg-[#1d1d1d]">
            Open app
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="px-2.5 pt-2.5 sm:px-4 sm:pt-4">
        <div className="relative mx-auto min-h-[min(92dvh,860px)] max-w-[1600px] overflow-hidden rounded-2xl bg-black text-white">
          <Halftone />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black via-black/70 to-transparent" aria-hidden />
          <div className="relative flex min-h-[min(92dvh,860px)] flex-col justify-between px-6 pt-8 pb-8 sm:px-12 lg:px-[112px] lg:pt-12">
            <hr className="border-white/80" />
            <div className="grid items-end gap-12 py-12 lg:grid-cols-[1.25fr_1fr]">
              <div>
                <p className={`${meta} rise text-white/60`}>Bittensor Global Hackathon 2026 · Track 3</p>
                <h1 className={`${display} rise mt-6 text-[clamp(40px,5.2vw,80px)] leading-[0.98] [animation-delay:120ms]`}>
                  See the risk
                  <br />
                  before you take it.
                </h1>
                <p className="rise mt-8 max-w-xl text-[clamp(17px,1.5vw,22px)] leading-snug text-[#a3a3a3] [animation-delay:300ms]">
                  Price forecasts, trader positioning, event odds, contract audits and subnet governance from Bittensor subnets, read by five agents and folded into one brief. Every number keeps its source.
                </p>
                <div className="rise mt-9 flex flex-wrap gap-3 [animation-delay:420ms]">
                  <Link href="/dashboard" className={btnLight}>
                    Open the app
                  </Link>
                  <Link href="/market" className={btnGhost}>
                    Subnet market
                  </Link>
                </div>
              </div>
              <div className="rise hidden justify-center rounded-2xl border border-white/10 bg-black/85 p-6 backdrop-blur-sm [animation-delay:500ms] lg:flex">
                <LandingAgents agents={agents} dark />
              </div>
            </div>

            <div className="relative border-t border-white/20 pt-7">
              <span className={`${meta} absolute top-0 left-0 -translate-y-1/2 bg-black pr-3 text-white/70`}>Built on Bittensor subnets</span>
              <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
                <div className="marquee-track flex w-max gap-14">
                  {ticker.map((s, i) => (
                    <span key={`${s.id}-${i}`} className="flex items-center gap-3 whitespace-nowrap" aria-hidden={i >= SUBNET_LIST.length}>
                      <span className="font-[family-name:var(--font-land-mono)] text-xs text-white/50">SN{s.netuid}</span>
                      <span className="text-xl font-light tracking-tight">{s.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Risk record */}
      <div className="mt-2.5 sm:mt-4">
        <Suspense fallback={<RecordFallback />}>
          <LiveRecord />
        </Suspense>
      </div>

      <Suspense fallback={<StatsFallback />}>
        <StatsStrip />
      </Suspense>
      <HowItWorks />

      {/* Agents */}
      <section id="agents" className="scroll-mt-20 px-2.5 pt-2.5 sm:px-4 sm:pt-4">
        <div className="mx-auto max-w-[1600px] rounded-2xl bg-black px-6 py-16 text-white sm:px-12 lg:px-[112px] lg:py-24">
          <hr className="border-white/40" />
          <div className="mt-14 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h2 className={`${display} text-[clamp(34px,4.4vw,64px)] leading-[1.02]`}>
              Five agents.
              <br />
              One briefing.
            </h2>
            <p className="max-w-md text-[17px] leading-snug text-[#a3a3a3]">Each agent applies written rules to subnet data and records why it decided. The coordinator reads them all and tells you what needs attention first.</p>
          </div>
          <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {AGENTS.map((a, i) => (
              <li key={a.id}>
                <Link href={`/agents/${a.id}`} className="flex h-full flex-col gap-6 rounded-2xl border-b-4 border-black bg-[#1a1a1a] p-6 transition hover:-translate-y-1 hover:bg-[#222]">
                  <p className={`${meta} text-white/50`}>
                    {String(i + 1).padStart(2, "0")} · {a.sector}
                  </p>
                  <div className="flex items-center gap-3">
                    <AgentAvatar id={a.id} size={36} />
                    <div>
                      <h3 className="text-xl font-light">{a.name}</h3>
                      <p className="text-xs text-white/50">{a.role}</p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[#bdbdbd]">{a.description}</p>
                  <p className="mt-auto font-[family-name:var(--font-land-mono)] text-[10px] tracking-wider text-white/40 uppercase">{a.subnets.join(" · ")}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={<SectionFallback />}>
        <SubnetMarketSection />
      </Suspense>
      <Suspense fallback={<SectionFallback dark />}>
        <GovernanceSection />
      </Suspense>

      <UseCases />
      <Comparison />
      <Developers />

      {/* Subnets */}
      <section id="subnets" className="mx-auto max-w-[1600px] scroll-mt-20 px-6 py-20 sm:px-12 lg:px-[112px] lg:py-28">
        <hr className="border-black/15" />
        <div className="mt-14 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <h2 className={`${display} text-[clamp(34px,4.4vw,64px)] leading-[1.02]`}>
            Decentralised intelligence,
            <br />
            one interface.
          </h2>
          <p className="max-w-md text-[17px] leading-snug text-[#6f6f6f]">Six subnets, each doing what its miners compete on. vibit calls them, hashes every input and output, and labels live and mock data plainly.</p>
        </div>
        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SUBNET_LIST.map((s) => (
            <li key={s.id} className="flex flex-col gap-5 rounded-2xl bg-[#f5f5f5] p-6">
              <div className="flex items-center justify-between">
                <span className={`${meta} text-[#6f6f6f]`}>SN{s.netuid}</span>
                <span className={`rounded-full px-2 py-0.5 font-[family-name:var(--font-land-mono)] text-[9px] tracking-wider uppercase ${isLive(s.id) ? "bg-[#dcf5e5] text-[#17804a]" : "bg-white text-[#6f6f6f]"}`}>{isLive(s.id) ? "live" : "mock"}</span>
              </div>
              <h3 className="text-2xl font-light tracking-tight">{s.name}</h3>
              <p className="text-sm leading-relaxed text-[#555]">{s.produces}</p>
              <p className={`${meta} mt-auto text-[#8a8a8a]`}>{s.sector}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-[1600px] scroll-mt-20 px-6 pb-24 sm:px-12 lg:px-[112px]">
        <hr className="border-black/15" />
        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <h2 className={`${display} text-[clamp(34px,4.4vw,64px)] leading-[1.02]`}>Answers</h2>
          <div className="divide-y divide-black/10 border-y border-black/10">
            {FAQ.map((f) => (
              <details key={f.q} className="faq-item group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-light">
                  {f.q}
                  <span className="faq-plus grid size-7 shrink-0 place-items-center rounded-full border border-black/15 text-base transition-transform">+</span>
                </summary>
                <p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-[#555]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <footer className="px-2.5 pb-2.5 sm:px-4 sm:pb-4">
        <div className="relative mx-auto max-w-[1600px] overflow-hidden rounded-2xl bg-black px-6 pt-20 pb-8 text-white sm:px-12 lg:px-[112px]">
          <Halftone className="opacity-40" />
          <div className="relative grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <div>
              <h2 className={`${display} text-[clamp(40px,6vw,88px)] leading-none`}>Open the app.</h2>
              <p className="mt-6 max-w-lg text-[17px] text-[#a3a3a3]">Start with the dashboard, ask for a Risk Brief, or point your own agent at the MCP server.</p>
            </div>
            <div className="flex flex-col items-start gap-4 lg:items-end">
              <div className="flex flex-wrap gap-3">
                <Link href="/dashboard" className={btnLight}>
                  Open the app
                </Link>
                <Link href="/mcp" className={btnGhost}>
                  Connect an agent
                </Link>
              </div>
              <p className="text-sm text-white/50">
                Running in {dataMode()} mode ·{" "}
                <Link href="/subnets" className="underline underline-offset-2 hover:text-white">
                  see subnet status
                </Link>
              </p>
            </div>
          </div>
          <div className="relative mt-20 flex flex-col gap-6 border-t border-white/15 pt-8 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between">
            <PixelText text="VIBIT" className="h-5 text-white" />
            <nav className="flex flex-wrap gap-6">
              <a href="/llms.txt" className="hover:text-white">
                llms.txt
              </a>
              <a href="/api/v1/openapi.json" className="hover:text-white">
                OpenAPI
              </a>
              <Link href="/ledger" className="hover:text-white">
                Provenance
              </Link>
              <Link href="/agents" className="hover:text-white">
                Agents
              </Link>
            </nav>
          </div>
          <p className="relative mt-6 max-w-3xl text-xs leading-relaxed text-white/40">Information, not financial advice or a security audit. Forecasts can be wrong, and a scan without findings does not mean a contract is safe. Built for the Bittensor Global Hackathon 2026.</p>
        </div>
      </footer>
    </div>
  );
}

const fmt = (n: number) => (n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : n.toPrecision(4));

async function LiveRecord() {
  await connection();
  const [v, scans] = await Promise.all([assetView("BTC", "24h"), store.scans(5)]);
  const callOf = (subnet: string) => v.calls.find((c) => c.subnet === subnet);
  const src = (subnet: string, netuid: number) => {
    const c = callOf(subnet);
    return { source: `SN${netuid} · ${c?.source ?? "n/a"}`, live: c?.source === "live", hash: c?.outputHash ? `#${c.outputHash.replace(/^sha256:/, "").slice(0, 6)}` : null };
  };
  const h = (x: string | null | undefined) => (x ? x.replace(/^sha256:/, "").slice(0, 12) + "…" : "—");
  const callView = (subnet: string, name: string): SpotCall | null => {
    const c = callOf(subnet);
    if (!c) return null;
    return { subnet: `SN${c.netuid} ${name}`, operation: c.operation, endpoint: c.endpoint.replace(/^https?:\/\//, "").slice(0, 32), source: c.source, latency: `${c.latencyMs} ms`, input: h(c.inputHash), output: h(c.outputHash), at: `${c.startedAt.slice(11, 16)} UTC` };
  };
  const last = v.forecast?.points.at(-1);
  const [e1, e2] = v.macro.top;
  const ev = (e: typeof e1) => (e ? `${e.entity} → ${e.counterparty ?? "?"}` : "—");
  const scan = scans.find((x) => x.status === "done");
  const sec = scan ? securityScore(scan.findings) : null;
  const worst = scan?.findings[0];
  const scanSrc = { source: scan?.engine === "bitsec" ? "SN60 · live" : "rules · not a subnet", live: scan?.engine === "bitsec", hash: scan ? `#${scan.sourceHash.replace(/^sha256:/, "").slice(0, 6)}` : null };
  const chutes = { source: `SN64 · ${isLive("chutes") ? "live" : "mock"}`, live: isLive("chutes"), hash: null };
  const tiers: SpotTier[] = [
    {
      key: "market",
      step: "Markets, forecast.",
      tag: "Markets · SN50 Synth + SN8 Vanta",
      call: callView("synth", "Synth"),
      rows: [
        { label: "Spot", value: v.forecast ? fmt(v.forecast.spot) : "—", ...src("synth", 50) },
        { label: "24h median", value: last ? fmt(last.p50) : "—", finding: "behind a paid terminal", ...src("synth", 50) },
        { label: "Miners long / short", value: v.consensus ? `${Math.round(v.consensus.long * 100)}% / ${Math.round(v.consensus.short * 100)}%` : "—", ...src("vanta", 8) },
      ],
    },
    {
      key: "events",
      step: "Events, weighed.",
      tag: "Events · SN6 Numinous",
      call: callView("numinous", "Numinous"),
      rows: [
        { label: e1 ? ev(e1) : "Top event", value: e1 ? `${Math.round(e1.probability * 100)}%` : "—", finding: "buried in a news feed", ...src("numinous", 6) },
        { label: e2 ? ev(e2) : "Next event", value: e2 ? `${Math.round(e2.probability * 100)}%` : "—", ...src("numinous", 6) },
        { label: "Event pressure", value: v.macro.pressure != null ? `${Math.round(v.macro.pressure * 100)}%` : "—", ...src("numinous", 6) },
      ],
    },
    {
      key: "security",
      step: "Contracts, checked.",
      tag: "Security · SN60 Bitsec + SN64 Chutes",
      call: scan ? { subnet: scan.engine === "bitsec" ? "SN60 Bitsec" : "heuristic rules", operation: "scan", endpoint: scan.name.slice(0, 32), source: scan.engine === "bitsec" ? "live" : "not a subnet", latency: scan.finishedAt ? `${Math.max(0, Date.parse(scan.finishedAt) - Date.parse(scan.createdAt))} ms` : "running", input: h(scan.sourceHash), output: `${scan.findings.length} findings`, at: `${(scan.finishedAt ?? scan.createdAt).slice(11, 16)} UTC` } : null,
      rows: [
        { label: "Contract score", value: sec ? `${sec.score}/100` : "not scanned", finding: "locked in an audit PDF", ...scanSrc },
        { label: "Worst finding", value: worst ? worst.severity : "—", ...scanSrc },
        { label: "Plain summary", value: scan?.summary ? "written" : "template", ...chutes },
      ],
    },
  ];
  return <BlindSpot tiers={tiers} header={`Risk record · BTC · 24h · signal ${v.signal.score > 0 ? "+" : ""}${v.signal.score}`} />;
}

function RecordFallback() {
  return <section className="min-h-[100lvh] bg-white" aria-hidden />;
}
