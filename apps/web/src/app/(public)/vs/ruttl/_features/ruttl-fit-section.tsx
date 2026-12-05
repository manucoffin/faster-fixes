import Link from "next/link";
import { SectionBody } from "../../../features/_components/section-body";
import { VsFitList } from "../../_features/vs-fit-list";
import { VsSection } from "../../_features/vs-section";

const ruttlFitPoints = [
  "Most of your review happens on designs, not live pages: images, PDFs and video frames in one place.",
  "Reviewers want to adjust CSS live on the page and copy the result into the codebase.",
  "A small design team fits the free Basic plan: one project, five pages, ten comments.",
  "You need 15 device sizes to sign off responsive layouts.",
  "You want one review board for designers and clients, with nothing to deploy.",
];

const fasterFixesFitPoints = [
  "You want an open-source tool you can self-host for data control or compliance.",
  "Your team grows and you do not want to pay per user.",
  "You want Claude Code, Cursor or Codex to read and resolve feedback over MCP.",
  "Your developers need the DOM selector, component path, console and network logs behind each report, plus a replay of the minute before it.",
  "You work in GitHub, Linear, Jira or Trello and want status to sync both ways.",
];

export function RuttlFitSection() {
  return (
    <VsSection
      eyebrow="Fit"
      title="Ruttl or FasterFixes: which one to pick"
      intro="Ruttl suits design-led teams that review screens, PDFs and video in one board. FasterFixes suits developer teams that fix client sites themselves and want each report to arrive ready to act on."
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <h3 className="text-xl font-medium tracking-tight">Pick Ruttl if</h3>
          <VsFitList points={ruttlFitPoints} className="mt-6" />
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
          <Link href="/alternatives/ruttl">Ruttl alternatives</Link> page
          compares eight tools on price, free plan and self-hosting.
        </p>
      </SectionBody>
    </VsSection>
  );
}
