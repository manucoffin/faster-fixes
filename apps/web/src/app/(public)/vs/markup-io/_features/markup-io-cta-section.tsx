import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { VsActions } from "../../_features/vs-actions";
import { VsCtaSection } from "../../_features/vs-cta-section";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

export function MarkupIoCtaSection() {
  return (
    <VsCtaSection
      title="Ready to switch from Markup.io?"
      body={`Try FasterFixes free: open-source, self-hostable, $${proPrice} a month flat, with GitHub, Linear, and Jira sync on paid plans and an MCP server for your AI coding agent.`}
      actions={
        <VsActions
          signupLabel="Try FasterFixes free"
          githubLabel="View on GitHub"
        />
      }
    />
  );
}
