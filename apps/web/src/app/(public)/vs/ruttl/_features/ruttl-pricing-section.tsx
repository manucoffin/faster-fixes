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
import {
  HOSTED_PRICING_CARD,
  SELF_HOSTED_PRICING_CARD,
  type VsPricingCard,
  VsPricingSummary,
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
  SELF_HOSTED_PRICING_CARD,
  HOSTED_PRICING_CARD,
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

      <VsPricingSummary cards={cards} />
    </VsSection>
  );
}
