import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { VsActions } from "../../_features/vs-actions";
import { VsCtaSection } from "../../_features/vs-cta-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];

export function GleapCtaSection() {
  return (
    <VsCtaSection
      title="Ready to switch from Gleap?"
      body={`Try the hosted plan free: ${freePlan.projects} project, ${freePlan.feedbacks} feedback items, no card. Or clone the repository and self-host it for $0. No support desk on the bill.`}
      actions={
        <VsActions
          signupLabel="Try FasterFixes free"
          githubLabel="View source on GitHub"
        />
      }
    />
  );
}
