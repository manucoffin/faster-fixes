import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import { SeatPricingChart } from "../../_components/illustrations/seat-pricing-chart";
import { VsActions } from "../../_features/vs-actions";
import {
  type VsPricingCard,
  VsPricingCards,
} from "../../_features/vs-pricing-cards";
import { VsSection } from "../../_features/vs-section";
import { SectionBody } from "../../../features/_components/section-body";

const { pro } = COMPETITOR_PRICES.ruttl.plans;
const teamSize = 5;
const ruttlTeamMonthly = formatAmount(pro.amount * teamSize, pro.currency);

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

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
    plan: `Pro plan, up to ${proPlan.seats} members`,
    price: `$${proPrice}`,
    suffix: "/ month",
    note: `Flat rate. Agency tier unlocks unlimited members at $${agencyPrice}/month. No per-seat charges as your team grows.`,
  },
  {
    vendor: `Ruttl · ${pro.name}`,
    plan: "Per user, unlimited projects",
    price: formatPrice(pro),
    suffix: "/ user / month",
    note: `${teamSize} users cost ${ruttlTeamMonthly}/month. Basic is free with 1 project and 5 pages, and Business is quoted on request.`,
  },
];

// Ruttl bills each user: a one-seat tier topped up per seat draws the same line.
const ruttlTiers = [{ name: pro.name, seats: 1, monthlyPrice: pro.amount }];

export function RuttlPricingSection() {
  return (
    <VsSection
      eyebrow="Pricing"
      title="Ruttl pricing vs FasterFixes: what you actually pay"
    >
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <SectionBody>
          <p>
            Ruttl charges per user. {pro.name} is{" "}
            {formatPublishedPrice(pro, "/user/month")}, so a team of {teamSize}{" "}
            pays {ruttlTeamMonthly}/month, with unlimited projects and 15 device
            sizes. Business is priced on request, and Ruttl publishes no annual
            price. Basic is free: 1 project, 5 pages, 10 comments and 1 GB of
            storage.
          </p>
          <p>
            FasterFixes is free to self-host under AGPL-3.0, with no seat count.
            Hosted plans are flat: Pro is ${proPrice}/month for {proPlan.seats}{" "}
            members, Agency covers unlimited members at ${agencyPrice}/month,
            and the Free plan keeps {freePlan.projects} project for evaluation.
          </p>
        </SectionBody>

        <div className="rounded-2xl bg-muted/50 p-4 sm:p-8">
          <SeatPricingChart
            competitorName="Ruttl"
            tiers={ruttlTiers}
            extraSeatPrice={pro.amount}
          />
        </div>
      </div>

      <div className="mt-12 md:mt-16">
        <VsPricingCards cards={cards} />
      </div>

      <div className="mt-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <VsActions
          signupLabel="Start hosted, free"
          githubLabel="Self-host from GitHub"
        />
        <p className="text-sm text-muted-foreground">
          Prices reflect each vendor&apos;s public pricing page at time of
          writing.
        </p>
      </div>
    </VsSection>
  );
}
