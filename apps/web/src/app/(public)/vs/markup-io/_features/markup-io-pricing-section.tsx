import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "../../../_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "../../../_helpers/format-competitor-price";
import { SectionBody } from "../../../features/_components/section-body";
import { SeatPricingChart } from "../../_components/illustrations/seat-pricing-chart";
import { VsActions } from "../../_features/vs-actions";
import {
  type VsPricingCard,
  VsPricingCards,
} from "../../_features/vs-pricing-cards";
import { VsSection } from "../../_features/vs-section";
import {
  markupIoPro,
  markupIoProBefore2025,
} from "../_helpers/markup-io-prices";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const { pro, business } = COMPETITOR_PRICES.markupIo.plans;
const usd = (amount: number) => formatAmount(amount, "USD");
const proYearly = pro.amount * 12;

const cards: VsPricingCard[] = [
  {
    vendor: "FasterFixes · Self-hosted",
    plan: "Open source under AGPL-3.0",
    price: "$0",
    suffix: "/ month, forever",
    note: "Deploy on infrastructure you already pay for, with no member limit. Same product as the hosted version.",
    highlight: true,
  },
  {
    vendor: "FasterFixes · Hosted",
    plan: `Pro plan, up to ${proPlan.seats} members`,
    price: `$${proPrice}`,
    suffix: "/ month",
    note: `GitHub, Linear, and Jira sync included. Agency covers unlimited members at $${agencyPrice}/month.`,
  },
  {
    vendor: "Markup.io · Pro",
    plan: "50 MarkUps a month, unlimited users",
    price: markupIoPro,
    suffix: "/ month",
    note: `No free plan. Business is ${formatPrice(business)}/month for 200 MarkUps, Enterprise is quote-only.`,
  },
];

// Markup.io Pro includes unlimited users, so its price holds flat whatever the team size.
const markupIoTiers = [
  { name: pro.name, seats: Infinity, monthlyPrice: pro.amount },
];

export function MarkupIoPricingSection() {
  return (
    <VsSection title="Markup.io pricing vs FasterFixes pricing">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <SectionBody>
          <p>
            Markup.io bills by MarkUps, each website, image, PDF, or video you
            put up for review, with unlimited users. Pro is {markupIoPro}/month
            for 50 MarkUps, Business is {formatPrice(business)}/month for 200,
            and Enterprise is quote-only. It raised Pro from{" "}
            {markupIoProBefore2025} to {markupIoPro} in January 2025, removed
            its free plan, and has no native GitHub, Linear, or Jira sync.
          </p>
          <p>
            FasterFixes is free to self-host, with no member limit. Hosted, Pro
            is ${proPrice}/month for up to {proPlan.seats} members with GitHub,
            Linear, and Jira sync included, and Agency covers unlimited members
            at ${agencyPrice}/month. A 5-person agency saves{" "}
            {usd(proYearly - proPrice * 12)}/year switching from Markup.io Pro
            to FasterFixes Pro. Self-hosting saves the full {usd(proYearly)}.
          </p>
        </SectionBody>

        <div className="rounded-2xl bg-muted/50 p-4 sm:p-8">
          <SeatPricingChart
            competitorName="Markup.io Pro"
            tiers={markupIoTiers}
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
