import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { VsActions } from "../../_features/vs-actions";
import { VsHero } from "../../_features/vs-hero";
import { markupIoPro } from "../_helpers/markup-io-prices";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

export function MarkupIoHero() {
  return (
    <VsHero
      breadcrumbLabel="Markup.io vs FasterFixes"
      title="Markup.io vs FasterFixes: what changes for a developer team"
      description={`Markup.io charges ${markupIoPro} a month for 50 MarkUps, with unlimited users and no free plan. FasterFixes self-hosts for $0 or costs $${proPrice} a month for up to ${proPlan.seats} members, and turns each report into a developer task. Here is what changes, line by line.`}
      actions={
        <VsActions
          signupLabel="Try FasterFixes free"
          githubLabel="Self-host on GitHub"
        />
      }
    />
  );
}
