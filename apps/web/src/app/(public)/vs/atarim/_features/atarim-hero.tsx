import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import Link from "next/link";
import { VsActions } from "../../_features/vs-actions";
import { VsHero } from "../../_features/vs-hero";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { pro } = COMPETITOR_PRICES.atarim.plans;

export function AtarimHero() {
  return (
    <VsHero
      breadcrumbLabel="Atarim alternative"
      eyebrow="Atarim alternative"
      title={
        <>
          The <span className="whitespace-nowrap">open-source</span> Atarim
          alternative for developer teams
        </>
      }
      description={
        <>
          Atarim is built for agencies that run client reviews with AI agents, a
          client portal and their own brand. FasterFixes is an{" "}
          <Link href="/open-source">open-source feedback widget</Link> for teams
          that fix the bugs themselves: each report reaches GitHub, Linear, Jira
          or Trello, and your coding agent over MCP. Hosted, it is ${proPrice} a
          month for up to {proPlan.seats} members, where Atarim {pro.name} is{" "}
          {formatPrice(pro)}/month, or{" "}
          {formatAmount(pro.billedYearlyAmount, pro.currency)} billed yearly,
          with AI credits on top.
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
