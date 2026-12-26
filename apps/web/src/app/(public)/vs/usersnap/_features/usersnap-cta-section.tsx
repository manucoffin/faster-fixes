import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { VsCtaSection } from "../../_features/vs-cta-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];

export function UsersnapCtaSection() {
  return (
    <VsCtaSection
      title="Ready to switch from Usersnap?"
      body={`Try the hosted plan free: ${freePlan.projects} project, ${freePlan.feedbacks} feedback items, no card. Or clone the repository and self-host it for $0.`}
    />
  );
}
