import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import {
  COMPETITOR_PRICES,
  type CompetitorPlan,
} from "@/app/(public)/_helpers/competitor-prices";
import {
  EXCHANGE_RATE_NOTE,
  formatAmount,
  formatPrice,
  formatPublishedPrice,
  formatUsdEquivalent,
} from "@/app/(public)/_helpers/format-competitor-price";
import { VsActions } from "../../_features/vs-actions";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import {
  type VsPricingCard,
  VsPricingCards,
} from "../../_features/vs-pricing-cards";
import { VsSection } from "../../_features/vs-section";
import { SectionBody } from "../../../features/_components/section-body";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

const { starter, growth, professional, premium } =
  COMPETITOR_PRICES.usersnap.plans;
const fasterFixesPro = `Pro · $${proPrice}/mo`;
const fasterFixesAgency = `Agency · $${agencyPrice}/mo`;

const cards: VsPricingCard[] = [
  {
    vendor: "FasterFixes · Self-hosted",
    plan: "Open source under AGPL-3.0",
    price: "$0",
    suffix: "/ month, forever",
    note: "Clone the repo, deploy on infrastructure you already pay for, and you owe us nothing. Same product as the hosted version.",
    highlight: true,
  },
  {
    vendor: "FasterFixes · Hosted",
    plan: `Pro plan, ${proPlan.seats} members and ${proPlan.projects} projects`,
    price: `$${proPrice}`,
    suffix: "/ month",
    note: `Flat rate. Agency removes both limits at $${agencyPrice}/month, whatever the number of client sites.`,
  },
  {
    vendor: `Usersnap · ${growth.name}`,
    plan: `Unlimited seats, ${growth.projects} projects`,
    price: formatPrice(growth),
    suffix: `/ month (${formatUsdEquivalent(growth)})`,
    note: `The first plan above ${starter.seats} seats. ${formatAmount(growth.billedYearlyAmount, growth.currency)}/month billed yearly, and ${professional.name} starts with the ${growth.projects + 1}th project.`,
  },
];

function formatUsersnapPlan(
  plan: CompetitorPlan & { readonly billedYearlyAmount: number },
) {
  return `${plan.name} · ${formatPublishedPrice(plan, "/mo")}, ${formatAmount(plan.billedYearlyAmount, plan.currency)}/mo yearly`;
}

// Each row pairs the cheapest plan of each tool that covers the same team.
const planMatchRows: VsComparisonRow[] = [
  {
    label: `${starter.seats} people, ${starter.projects} projects`,
    cells: [fasterFixesPro, formatUsersnapPlan(starter)],
  },
  {
    label: `${proPlan.seats} people, ${proPlan.projects} projects`,
    cells: [fasterFixesPro, formatUsersnapPlan(growth)],
  },
  {
    label: `Any team, up to ${growth.projects} projects`,
    cells: [fasterFixesAgency, formatUsersnapPlan(growth)],
  },
  {
    label: `Any team, up to ${professional.projects} projects`,
    cells: [fasterFixesAgency, formatUsersnapPlan(professional)],
  },
  {
    label: `Any team, up to ${premium.projects} projects`,
    cells: [fasterFixesAgency, formatUsersnapPlan(premium)],
  },
  {
    label: "On your own server",
    cells: [
      { type: "yes", note: "$0 self-hosted" },
      { type: "no", note: "Cloud-only" },
    ],
  },
];

export function UsersnapPricingSection() {
  return (
    <VsSection
      eyebrow="Pricing"
      title="Usersnap pricing vs FasterFixes: what you actually pay"
    >
      <SectionBody className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-16">
        <p>
          Usersnap bills in euros and sizes its plans by projects.{" "}
          {starter.name} is {formatPrice(starter)}/month for {starter.seats}{" "}
          seats and {starter.projects} projects. Seats are unlimited from{" "}
          {growth.name}, at {formatPrice(growth)} for {growth.projects}{" "}
          projects, so projects set the price from there: {professional.name} is{" "}
          {formatPrice(professional)} for {professional.projects} and{" "}
          {premium.name} {formatPrice(premium)} for {premium.projects}. There is
          no free plan, only a trial.
        </p>
        <p>
          FasterFixes is free to self-host under AGPL-3.0, with no seat or
          project count. Hosted plans are flat: Pro is ${proPrice}/month for{" "}
          {proPlan.seats} members and {proPlan.projects} projects, and Agency
          covers unlimited members and projects at ${agencyPrice}/month. The
          Free plan keeps {freePlan.projects} project, with no time limit and no
          card.
        </p>
      </SectionBody>

      <div className="mt-12 md:mt-16">
        <VsPricingCards cards={cards} />
      </div>

      <div className="mt-12 md:mt-16">
        <VsComparisonTable
          competitorName="Usersnap"
          labelHeader="Your team"
          rows={planMatchRows}
          footnote={`Each row is the cheapest plan of each tool that covers the team. Usersnap ${growth.name} includes ${growth.projects} projects, so a team with ${proPlan.projects + 1} to ${growth.projects} projects needs FasterFixes Agency. Monthly list prices checked on usersnap.com/pricing on December 7, 2026, billed-yearly rates on November 19, 2026. Usersnap bills in EUR and FasterFixes in USD. ${EXCHANGE_RATE_NOTE}`}
        />
      </div>

      <div className="mt-10">
        <VsActions
          signupLabel="Start hosted, free"
          githubLabel="Self-host from GitHub"
        />
      </div>
    </VsSection>
  );
}
