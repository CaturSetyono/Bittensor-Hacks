// Landing sections below the record story. Server components; tabs are the only client part.
import Link from "next/link";
import { connection } from "next/server";
import { AGENTS, latestRuns } from "@/lib/agents";
import { callStats24h } from "@/lib/health";
import { isLive, SUBNET_LIST } from "@/lib/subnets/registry";
import { Halftone } from "./halftone";
import { Tabs } from "./tabs";

const display = "font-[family-name:var(--font-land)] font-light tracking-[-0.04em]";
const meta = "font-[family-name:var(--font-land-mono)] text-[11px] tracking-[0.14em] uppercase";
const mono = "font-[family-name:var(--font-land-mono)]";
const wrap = "mx-auto max-w-[1600px] px-6 sm:px-12 lg:px-[112px]";
const TEAL = "#3f9aa8";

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

/* 1. Live numbers ---------------------------------------------------------------- */

export async function StatsStrip() {
  await connection();
  const [day, runs] = await Promise.all([callStats24h(), latestRuns()]);
  const avg = day.avgLatencyMs;
  const decisions = Object.values(runs).reduce((n, r) => n + (r?.decisions.length ?? 0), 0);
  const stats = [
    { value: String(day.calls), label: "Subnet calls, last 24h", note: `${day.live} live · every one hashed` },
    { value: `${SUBNET_LIST.filter((s) => isLive(s.id)).length}/${SUBNET_LIST.length}`, label: "Subnets live", note: "the rest labelled mock" },
    { value: avg ? `${avg}` : "—", unit: "ms", label: "Average call latency", note: "reads retried once" },
    { value: String(decisions), label: "Agent decisions on record", note: `${AGENTS.length} agents, rules in plain text` },
  ];
  return (
    <section className={`${wrap} py-20 lg:py-24`}>
      <Head tag="Running right now" title="Numbers from this instance, not a pitch deck." />
      <dl className="mt-14 grid grid-cols-2 border-t border-black/10 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={`flex flex-col gap-3 border-b border-black/10 py-8 pr-6 lg:border-b-0 ${i ? "lg:border-l lg:pl-8" : ""} ${i % 2 ? "border-l pl-6 lg:pl-8" : ""}`}>
            <dt className={`${meta} order-2 text-[#6f6f6f]`}>{s.label}</dt>
            <dd className={`${display} order-1 text-[clamp(44px,5vw,80px)] leading-none`}>
              {s.value}
              {s.unit && <span className="ml-1 text-[0.35em] tracking-normal text-[#8a8a8a]">{s.unit}</span>}
            </dd>
            <p className="order-3 text-sm text-[#8a8a8a]">{s.note}</p>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function StatsFallback() {
  return <section className={`${wrap} h-[420px] py-24`} aria-hidden />;
}

/* 2. How it works ---------------------------------------------------------------- */

const STEPS = [
  { n: "01", title: "Call", body: "Adapters ask six subnets for forecasts, positioning, event odds, audits, on-chain investigations and text. Reads retry once; a subnet without a key falls back to labelled mock data.", code: ["synth.forecast(BTC, 24h)", "vanta.consensus(BTC/USDC)", "numinous.round(latest)"] },
  { n: "02", title: "Prove", body: "Every call is timed and its input and output hashed with SHA-256, then stored as a record anyone can open from the value it produced.", code: ["in  #3f9a1c0b…", "out #b7d204e1…", "412 ms · live"] },
  { n: "03", title: "Score", body: "Forecast direction, miner consensus and event pressure combine into one signal. Positions get a liquidation chance, contracts a security score, subnets a structural and a governance score.", code: ["signal = .5 synth", "       + .3 vanta", "       + .2 events"] },
  { n: "04", title: "Act", body: "Five agents apply written rules to the scores and record each decision with its reason. Watched items raise alerts; the coordinator writes the briefing.", code: ["nimbus → reduce SOL 20x", "lumen  → monitor Iran", "quill  → caution Vault"] },
];

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 px-2.5 sm:px-4">
      <div className={`${wrap} rounded-2xl bg-[#f5f5f5] py-20 lg:py-24`}>
        <Head tag="How it works" title={<>From subnet output<br />to a decision, in four steps.</>} intro="Nothing is a black box. Each step leaves something you can inspect: a call record, a hash, a weight, a rule." />
        <ol className="relative mt-16 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <span aria-hidden className="absolute top-[38px] right-10 left-10 hidden h-px bg-[linear-gradient(to_right,#11111140_50%,transparent_0)] bg-[length:10px_1px] xl:block" />
          {STEPS.map((s) => (
            <li key={s.n} className="group relative flex flex-col rounded-2xl border border-black/5 bg-white p-6 transition duration-500 hover:-translate-y-1 hover:shadow-[0_24px_60px_#0000001a]">
              <span className={`${mono} relative z-10 grid size-[30px] place-items-center rounded-full bg-[#111] text-[11px] text-white transition group-hover:bg-[#3f9aa8]`}>{s.n}</span>
              <h3 className="mt-8 text-2xl font-light tracking-tight">{s.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-[#555]">{s.body}</p>
              <pre className={`${mono} mt-auto overflow-hidden rounded-lg bg-[#f7f7f7] p-3 pt-3 text-[11px] leading-relaxed text-[#444]`} style={{ marginTop: 24 }}>
                {s.code.join("\n")}
              </pre>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* 3. Use cases ------------------------------------------------------------------- */

function Mock({ title, rows, foot }: { title: string; rows: { k: string; v: string; tone?: "bad" | "warn" | "ok" }[]; foot: string }) {
  const tone = { bad: "#d4483b", warn: "#c98a0c", ok: "#17804a" };
  return (
    <div className="rounded-2xl bg-[#f9f9f9] p-2 shadow-[0_2px_6px_#0000001f,0_30px_80px_#00000026]">
      <div className={`${meta} flex justify-between px-4 pt-2 pb-3 text-[10px] text-[#6f6f6f]`}>
        <span>{title}</span>
        <span style={{ color: TEAL }}>sourced</span>
      </div>
      <div className="rounded-xl bg-white">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center justify-between gap-4 border-b border-[#efefef] px-4 py-3 last:border-0">
            <span className={`${mono} text-[11px] tracking-[0.08em] text-[#555] uppercase`}>{r.k}</span>
            <span className={`${mono} text-[13px]`} style={{ color: r.tone ? tone[r.tone] : "#111" }}>
              {r.v}
            </span>
          </div>
        ))}
      </div>
      <p className={`${mono} px-4 pt-3 pb-2 text-[10px] text-[#8a8a8a]`}>{foot}</p>
    </div>
  );
}

const CASES = [
  {
    key: "traders",
    label: "Traders",
    title: "Know your liquidation odds before the market tells you.",
    points: ["Synth's 24h price distribution, not a single target", "Liquidation chance and 95% VaR for any leveraged position", "What Vanta's miners are actually holding", "Conflict events that move risk assets"],
    href: "/predict",
    cta: "Check a position",
    mock: <Mock title="Position · SOL long 20x" rows={[{ k: "Liquidation", v: "176.77" }, { k: "Chance within 24h", v: "31%", tone: "bad" }, { k: "95% VaR", v: "$809" }, { k: "nimbus says", v: "reduce", tone: "warn" }]} foot="Example · SN50 Synth forecast · call #3f9a1c" />,
  },
  {
    key: "defi",
    label: "DeFi teams",
    title: "Scan a contract before anyone deposits into it.",
    points: ["Bitsec miner agents look for high and critical bugs", "Findings ranked with file, line and a fix", "A plain summary written by Chutes", "Watch a contract and get an alert when its score drops"],
    href: "/security",
    cta: "Scan a contract",
    mock: <Mock title="Scan · Vault.sol" rows={[{ k: "Security score", v: "44/100", tone: "bad" }, { k: "Reentrancy · line 42", v: "high", tone: "bad" }, { k: "Unchecked call · line 61", v: "medium", tone: "warn" }, { k: "quill says", v: "caution", tone: "warn" }]} foot="Example · SN60 Bitsec · SN64 Chutes summary" />,
  },
  {
    key: "alpha",
    label: "Alpha holders",
    title: "Check who controls a subnet before you stake into it.",
    points: ["Structural score for every subnet token", "Takeover risk from conviction locks", "Owner selling and large exits against the pool", "Owner money and sandwich trades traced on Chain Insights"],
    href: "/governance",
    cta: "Open the governance board",
    mock: <Mock title="Governance · SN64 Chutes" rows={[{ k: "Governance score", v: "76/100", tone: "ok" }, { k: "Owner is king", v: "178% of bar", tone: "ok" }, { k: "Sandwiches · 7d", v: "5", tone: "warn" }, { k: "Owner → exchange", v: "$8.86K", tone: "warn" }]} foot="Example · Taoswap market data · SN134 Chain Insights" />,
  },
  {
    key: "agents",
    label: "AI agents",
    title: "Give your agent a risk check it can cite.",
    points: ["Fourteen MCP tools, from predict_asset to account_risk", "Every answer includes the call ids behind it", "Typed SDK and an OpenAPI document", "llms.txt for agents that read the web"],
    href: "/mcp",
    cta: "Connect over MCP",
    mock: <Mock title="MCP · risk_brief(BTC)" rows={[{ k: "Risk", v: "low", tone: "ok" }, { k: "Signal", v: "+6" }, { k: "Top event", v: "Iran → US 47%" }, { k: "Calls cited", v: "3" }]} foot="Example · tools/call · vibit-mcp 0.2.0" />,
  },
];

export function UseCases() {
  return (
    <section className={`${wrap} py-20 lg:py-28`}>
      <Head tag="Who it is for" title={<>Built for whoever<br />carries the risk.</>} intro="Same record, four ways in: a screen for traders, a scanner for protocol teams, a governance board for alpha holders, an API for agents." />
      <Tabs
        className="mt-14"
        items={CASES.map((c) => ({
          key: c.key,
          label: c.label,
          content: (
            <div className="grid items-center gap-10 lg:grid-cols-[1fr_minmax(0,520px)] lg:gap-20">
              <div>
                <h3 className={`${display} text-[clamp(28px,2.8vw,42px)] leading-[1.08]`}>{c.title}</h3>
                <ul className="mt-8 divide-y divide-black/10 border-y border-black/10">
                  {c.points.map((p, i) => (
                    <li key={p} className="flex gap-4 py-3.5 text-[15px] text-[#333]">
                      <span className={`${mono} pt-0.5 text-[11px] text-[#8a8a8a]`}>{String(i + 1).padStart(2, "0")}</span>
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={c.href} className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-black px-6 text-[13px] font-medium text-white transition hover:bg-[#1d1d1d]">
                  {c.cta}
                </Link>
              </div>
              {c.mock}
            </div>
          ),
        }))}
      />
    </section>
  );
}

/* 4. Comparison ------------------------------------------------------------------ */

const COMPARE: { f: string; apart: string; vibit: string }[] = [
  { f: "Price outlook", apart: "One target price, or a paid terminal", vibit: "Full 24h distribution from Synth miners" },
  { f: "Positioning", apart: "Exchange funding and open interest", vibit: "What Vanta's ranked miners hold" },
  { f: "Event risk", apart: "Headlines you weigh yourself", vibit: "Numinous probabilities, grouped by entity" },
  { f: "Contract safety", apart: "An audit PDF from months ago", vibit: "A fresh Bitsec scan, scored and watched" },
  { f: "Subnet token risk", apart: "A price chart and a holder count", vibit: "Structural score, market signal and a pre-trade check" },
  { f: "Subnet control", apart: "Discord rumours about the owner", vibit: "Takeover risk, owner exits and Chain Insights money flows" },
  { f: "Where a number came from", apart: "Trust the vendor", vibit: "Subnet, mode and SHA-256 of the call" },
  { f: "Automation", apart: "Screens built for people", vibit: "MCP, REST, SDK and five agents with written rules" },
];

export function Comparison() {
  return (
    <section className="px-2.5 sm:px-4">
      <div className={`${wrap} relative overflow-hidden rounded-2xl py-20 text-[#111] lg:py-28`} style={{ background: "radial-gradient(70% 90% at 85% 10%, #c4ffff 0%, transparent 60%), radial-gradient(60% 70% at 0% 100%, #d9ecff 0%, transparent 65%), #f2fbfc" }}>
        <div aria-hidden className="absolute inset-y-0 right-0 w-1/2 [mask-image:linear-gradient(to_left,black,transparent)]">
          <Halftone color="#3f9aa8" className="opacity-25" />
        </div>
        <div className="relative">
          <Head tag="Why vibit" title={<>One record<br />instead of six tabs.</>} intro="Each feed exists somewhere already. What did not exist is one place that puts them side by side and shows its working." />
          <div className="mt-14 overflow-hidden rounded-2xl border border-black/10 bg-white/70 backdrop-blur-sm">
            <div className={`${meta} grid grid-cols-[1.1fr_1fr_1fr] border-b border-black/10 text-[10px] text-[#6f6f6f]`}>
              <span className="px-5 py-3">Question</span>
              <span className="px-5 py-3">Separate tools</span>
              <span className="px-5 py-3" style={{ color: TEAL }}>
                vibit
              </span>
            </div>
            {COMPARE.map((r) => (
              <div key={r.f} className="grid grid-cols-[1.1fr_1fr_1fr] border-t border-black/5 text-sm transition hover:bg-white">
                <span className="px-5 py-4 font-medium">{r.f}</span>
                <span className="flex items-start gap-2 px-5 py-4 text-[#8a8a8a]">
                  <span aria-hidden className="mt-2 h-px w-3 shrink-0 bg-black/25" />
                  {r.apart}
                </span>
                <span className="flex items-start gap-2 px-5 py-4">
                  <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: TEAL, boxShadow: `0 0 10px ${TEAL}` }} />
                  {r.vibit}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* 5. Developers ------------------------------------------------------------------ */

const SNIPPETS = [
  {
    key: "mcp",
    label: "MCP",
    file: "claude_desktop_config.json",
    code: `{
  "mcpServers": {
    "vibit": {
      "command": "node",
      "args": ["packages/mcp/dist/cli.js"],
      "env": { "VIBIT_BASE_URL": "https://your-vibit-host" }
    }
  }
}`,
  },
  {
    key: "sdk",
    label: "SDK",
    file: "check.ts",
    code: `import { createClient } from "@vibit/sdk";

const vibit = createClient({ baseUrl: "https://your-vibit-host" });

const brief = await vibit.brief("BTC");
console.log(brief.risk, brief.narrative);

const scan = await vibit.scan([{ path: "Vault.sol", content }], "Vault");`,
  },
  {
    key: "rest",
    label: "REST",
    file: "shell",
    code: `curl "$VIBIT/api/v1/predict?asset=BTC&horizon=24h"

curl -X POST "$VIBIT/api/v1/position" \\
  -H "content-type: application/json" \\
  -d '{"asset":"SOL","horizon":"24h","side":"long","entry":185,"size":1000,"leverage":20}'

curl -X POST "$VIBIT/api/v1/agents/run"`,
  },
];

export function Developers() {
  return (
    <section id="developers" className="scroll-mt-20 px-2.5 pt-2.5 sm:px-4 sm:pt-4">
      <div className={`${wrap} rounded-2xl bg-[#0a0a0a] py-20 text-white lg:py-28`}>
        <div className="grid gap-14 lg:grid-cols-[1fr_minmax(0,640px)] lg:gap-20">
          <div>
            <Head dark tag="For developers and agents" title={<>Plug your agent<br />into the subnets.</>} />
            <p className="mt-8 max-w-md text-[17px] leading-snug text-[#a3a3a3]">The same tools the dashboard uses, over MCP, REST or a typed client with no dependencies. Answers carry the ids of the calls behind them.</p>
            <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
              {[
                ["/mcp", "MCP server", "14 tools · /api/mcp"],
                ["/api/v1/openapi.json", "OpenAPI", "REST under /api/v1"],
                ["/llms.txt", "llms.txt", "plain-text summary"],
              ].map(([href, name, note]) => (
                <li key={href}>
                  <a href={href} className="group flex items-center justify-between py-4">
                    <span className="text-lg font-light">{name}</span>
                    <span className={`${mono} flex items-center gap-3 text-[11px] text-white/50 group-hover:text-white`}>
                      {note} <span className="transition group-hover:translate-x-1">→</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <Tabs
            dark
            className="lg:pt-16"
            items={SNIPPETS.map((s) => ({
              key: s.key,
              label: s.label,
              content: (
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111]">
                  <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
                    <span className="size-2.5 rounded-full bg-white/15" />
                    <span className="size-2.5 rounded-full bg-white/15" />
                    <span className="size-2.5 rounded-full bg-white/15" />
                    <span className={`${mono} ml-3 text-[11px] text-white/45`}>{s.file}</span>
                  </div>
                  <pre className={`${mono} overflow-x-auto p-5 text-[12.5px] leading-relaxed text-[#d6d6d6]`}>{s.code}</pre>
                </div>
              ),
            }))}
          />
        </div>
      </div>
    </section>
  );
}
