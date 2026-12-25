import Link from "next/link";
import { Body, PageHead, Panel } from "@/components/ui";
import { ASSETS } from "@/lib/service";

const ENTITIES = ["Iran", "Russia", "United States", "European Union", "Amazon"];

export default function BriefIndex() {
  return (
    <>
      <PageHead title="Risk Brief" sub="One page per asset, contract scan or entity: market score, security score and event risk, with a short narrative from Chutes (SN64). Each part links to its subnet call." />
      <Body>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Assets" sub="Synth, Vanta and Numinous">
            <div className="flex flex-wrap gap-2 p-4">
              {ASSETS.map((a) => (
                <Link key={a} href={`/brief/${a}`} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-edge">
                  {a}
                </Link>
              ))}
            </div>
          </Panel>
          <Panel title="Entities" sub="Numinous event forecasts">
            <div className="flex flex-wrap gap-2 p-4">
              {ENTITIES.map((e) => (
                <Link key={e} href={`/brief/${encodeURIComponent(e)}`} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-edge">
                  {e}
                </Link>
              ))}
            </div>
          </Panel>
          <Panel title="Contracts" sub="Bitsec scans">
            <p className="p-4 text-sm text-muted">
              Run a scan on the <Link href="/security" className="text-fg underline">Security</Link> page, then open its brief from the report.
            </p>
          </Panel>
        </div>
      </Body>
    </>
  );
}
