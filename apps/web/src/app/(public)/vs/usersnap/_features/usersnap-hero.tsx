import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPublishedPrice } from "@/app/(public)/_helpers/format-competitor-price";
import Link from "next/link";
import { VsActions } from "../../_features/vs-actions";
import { VsHero } from "../../_features/vs-hero";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { starter } = COMPETITOR_PRICES.usersnap.plans;

export function UsersnapHero() {
  return (
    <VsHero
      breadcrumbLabel="Usersnap alternative"
      eyebrow="Usersnap alternative"
      title={
        <>
          The <span className="whitespace-nowrap">open-source</span> Usersnap
          alternative built for developer teams
        </>
      }
      description={
        <>
          FasterFixes is an{" "}
          <Link href="/open-source">open-source feedback widget</Link> you can
          self-host for free. Every report reaches GitHub, Linear, Jira or
          Trello, and your coding agent over MCP. Hosted, it is ${proPrice} a
          month for {proPlan.seats} members and {proPlan.projects} projects,
          where Usersnap {starter.name} is{" "}
          {formatPublishedPrice(starter, "/month")} for {starter.seats} seats
          and {starter.projects} projects.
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
