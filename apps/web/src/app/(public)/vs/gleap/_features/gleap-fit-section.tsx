import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import Link from "next/link";
import { SectionBody } from "../../../features/_components/section-body";
import { VsFitList } from "../../_features/vs-fit-list";
import { VsSection } from "../../_features/vs-section";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { team } = COMPETITOR_PRICES.gleap.plans;

const gleapFitPoints = [
  "Support sits inside your own product, for logged-in users: live chat, a shared inbox and an AI agent answering them.",
  `You want a help center, surveys, product tours and a roadmap in the same tool, from ${team.name}.`,
  "You ship native apps: Gleap has SDKs for iOS and Android, with React Native, Flutter and Capacitor wrappers.",
  "You want a hosted coding agent: Kai Code turns a confirmed bug into a pull request.",
];

const fasterFixesFitPoints = [
  "You are an agency or freelancer collecting feedback from clients on live websites.",
  "Clients should report a bug without an account or an extension.",
  `The price should stay flat as the team grows: $${proPrice}/month, with no AI usage on top.`,
  "Client feedback has to stay on your own infrastructure: FasterFixes is open source and self-hostable.",
  "Your own coding agent should fix the feedback: Claude Code, Cursor or Codex, over MCP.",
];

export function GleapFitSection() {
  return (
    <VsSection
      eyebrow="Fit"
      title="Gleap or FasterFixes: which one to pick"
      intro="Gleap suits product teams that run customer support inside their app and want bug reports in the same inbox. FasterFixes suits agencies and developers who fix client websites and want each report to arrive ready to act on."
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <h3 className="text-xl font-medium tracking-tight">Pick Gleap if</h3>
          <VsFitList points={gleapFitPoints} className="mt-6" />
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
          <Link href="/alternatives/gleap">Gleap alternatives</Link> page
          compares eight tools on price, free plan, live chat and session
          replay.
        </p>
      </SectionBody>
    </VsSection>
  );
}
