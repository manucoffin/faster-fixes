import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import { VsSection } from "../../_features/vs-section";
import {
  markupIoPriceRise,
  markupIoPro,
  markupIoProBefore2025,
} from "../_helpers/markup-io-prices";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

const points: VsPoint[] = [
  {
    title: `The ${markupIoPriceRise}% price shock`,
    body: `In January 2025 Markup.io raised Pro from ${markupIoProBefore2025} to ${markupIoPro} per month and eliminated the free plan entirely. Long-time customers reported a 280% increase on existing accounts and threats of data deletion for non-payment. FasterFixes is $${proPrice}/mo flat, or $0 if you self-host.`,
  },
  {
    title: "No native tracker integrations",
    body: `Markup.io has no native Jira, Linear, or GitHub sync on any plan. Feedback stays in a comments tab unless you route it to your tracker yourself through Zapier. FasterFixes includes GitHub, Linear, and Jira sync from the $${proPrice}/mo plan.`,
  },
  {
    title: "Chrome extension dependency",
    body: "Markup.io needs a Chrome extension to review auth-gated, localhost, or staging URLs. That blocks mobile review entirely on those projects. FasterFixes runs as an in-page widget on every device the page already supports, no extension, no browser lock-in.",
  },
  {
    title: "Feedback lands as a comment, not a developer task",
    body: "Markup.io captures coordinates and a screenshot. Developers still need to chase down which component, which selector, which file. FasterFixes captures the React component path, CSS selector, browser context, and ships a structured task ready for an issue tracker or an AI coding agent.",
  },
];

export function MarkupIoWhySwitchSection() {
  return (
    <VsSection
      tone="muted"
      title="Why teams compare Markup.io and FasterFixes"
      intro="Both tools let a client click a page and leave a comment. The difference starts after the click: what the report carries, and who can act on it without asking a follow-up question."
    >
      <VsPointGrid points={points} />
    </VsSection>
  );
}
