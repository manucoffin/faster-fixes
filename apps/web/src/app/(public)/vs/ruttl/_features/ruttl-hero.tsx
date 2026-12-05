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
const { pro } = COMPETITOR_PRICES.ruttl.plans;
const teamSize = 5;

export function RuttlHero() {
  return (
    <VsHero
      breadcrumbLabel="Ruttl alternative"
      eyebrow="Ruttl alternative"
      title={
        <>
          The <span className="whitespace-nowrap">open-source</span> Ruttl
          alternative built for developer teams
        </>
      }
      description={
        <>
          FasterFixes is an{" "}
          <Link href="/open-source">open-source feedback widget</Link> you can
          self-host for free. Every report reaches GitHub, Linear, Jira or
          Trello, and your coding agent over MCP. Hosted, it is ${proPrice} a
          month for up to {proPlan.seats} members, where Ruttl {pro.name} is{" "}
          {formatPrice(pro)} per user, or{" "}
          {formatAmount(pro.amount * teamSize, pro.currency)} a month for{" "}
          {teamSize}.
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
