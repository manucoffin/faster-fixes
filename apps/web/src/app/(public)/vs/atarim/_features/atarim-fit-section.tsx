import Link from "next/link";
import { SectionBody } from "../../../features/_components/section-body";
import { VsFitList } from "../../_features/vs-fit-list";
import { VsSection } from "../../_features/vs-section";

const atarimFitPoints = [
  "Whitelabel: your brand replaces Atarim's on the client dashboard. FasterFixes white-labels the widget only.",
  "Client portal: clients log in or follow a guest link to their own projects. FasterFixes has no portal.",
  "WordPress: you want the dedicated plugin rather than a script tag you maintain.",
  "AI agents: six agents cover project management, design, content, SEO, accessibility and functionality inside the dashboard.",
  "Tracker breadth: Asana, ClickUp, Monday.com and Basecamp are listed connections.",
];

const fasterFixesFitPoints = [
  "Your developers fix the bugs and need the DOM selector, component tree, console and network logs behind each report.",
  "Client data stays on your infrastructure: FasterFixes self-hosts for $0, Atarim is cloud-only.",
  "You want Claude Code, Cursor or Codex to read a Feedback and propose the fix over MCP.",
  "You work in GitHub or Linear and want status to sync both ways.",
  "You want a flat bill, with no AI credits on top of the plan.",
];

export function AtarimFitSection() {
  return (
    <VsSection
      eyebrow="Fit"
      title="Atarim or FasterFixes: which one to pick"
      intro="Atarim suits agencies that run client reviews with AI agents, a branded portal and a WordPress plugin. FasterFixes suits developer teams that ship and fix client sites themselves."
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <h3 className="text-xl font-medium tracking-tight">Pick Atarim if</h3>
          <VsFitList points={atarimFitPoints} className="mt-6" />
        </div>
        <div>
          <h3 className="text-xl font-medium tracking-tight">
            Pick FasterFixes if
          </h3>
          <VsFitList points={fasterFixesFitPoints} className="mt-6" />
        </div>
      </div>
      <SectionBody className="mt-12 max-w-2xl">
        <p>
          If neither fits, our{" "}
          <Link href="/alternatives/atarim">Atarim alternatives</Link> page
          compares nine tools on price, free plan and self-hosting.
        </p>
      </SectionBody>
    </VsSection>
  );
}
