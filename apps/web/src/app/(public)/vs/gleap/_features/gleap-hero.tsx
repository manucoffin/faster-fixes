import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatAmount } from "@/app/(public)/_helpers/format-competitor-price";
import Link from "next/link";
import { VsActions } from "../../_features/vs-actions";
import { VsHero } from "../../_features/vs-hero";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { hobby, team } = COMPETITOR_PRICES.gleap.plans;
const usd = (amount: number) => formatAmount(amount, "USD");

export function GleapHero() {
  return (
    <VsHero
      breadcrumbLabel="Gleap vs FasterFixes"
      eyebrow="Gleap vs FasterFixes"
      title="Gleap vs FasterFixes: which fits your feedback workflow"
      description={
        <>
          Gleap is an in-app support and feedback platform for product teams,
          from {usd(hobby.billedYearlyAmount)} a month billed yearly, or{" "}
          {usd(team.billedYearlyAmount)} for {team.name}. FasterFixes is an{" "}
          <Link href="/open-source">open-source feedback widget</Link> for
          agencies and freelancers fixing client websites: $0 self-hosted, or $
          {proPrice} a month flat for {proPlan.seats} members. One answers your
          users, the other hands a client&apos;s bug to your coding agent.
        </>
      }
      actions={
        <VsActions
          signupLabel="Start for free"
          githubLabel="View source on GitHub"
        />
      }
    />
  );
}
