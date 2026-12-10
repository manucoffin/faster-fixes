import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatAmount } from "@/app/(public)/_helpers/format-competitor-price";
import { VsActions } from "../../_features/vs-actions";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import { VsSection } from "../../_features/vs-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

const { plans, otherPrices } = COMPETITOR_PRICES.gleap;
const { hobby, team } = plans;
const usd = (amount: number) => formatAmount(amount, "USD");

const planCell = (plan: {
  name: string;
  amount: number;
  billedYearlyAmount: number;
}) =>
  `${plan.name} · ${usd(plan.amount)}/mo, ${usd(plan.billedYearlyAmount)}/mo yearly`;

// Each row pairs the cheapest plan of each tool that covers the same team.
// Gleap's Team has unlimited seats, so it covers every team past one person.
const planMatchRows: VsComparisonRow[] = [
  {
    label: `${freePlan.seats} person, ${freePlan.projects} project`,
    cells: [`Free · $0, ${freePlan.feedbacks} Feedback items`, planCell(hobby)],
  },
  {
    label: `${proPlan.seats} people, up to ${proPlan.projects} projects`,
    cells: [`Pro · $${proPrice}/mo`, planCell(team)],
  },
  {
    label: `More than ${proPlan.seats} people`,
    cells: [`Agency · $${agencyPrice}/mo`, planCell(team)],
  },
  {
    label: "AI usage",
    cells: [
      "None billed: bring your own coding agent",
      `About ${usd(otherPrices.aiConversation.amount)} per Kai conversation`,
    ],
  },
  {
    label: "On your own server",
    cells: [
      { type: "yes", note: "$0 self-hosted" },
      { type: "no", note: "Cloud only" },
    ],
  },
];

export function GleapPricingSection() {
  return (
    <VsSection
      eyebrow="Pricing"
      title="FasterFixes vs Gleap: what you actually pay"
      intro={`Gleap ${hobby.name} is ${usd(hobby.billedYearlyAmount)}/mo billed yearly for ${hobby.seats} seat, ${hobby.projects} project and no integrations. ${team.name}, at ${usd(team.billedYearlyAmount)}/mo billed yearly, adds unlimited seats, integrations and session replay. There is no free plan, only a 7-day trial, and Kai is billed on top. FasterFixes is flat: $${proPrice}/mo for Pro, $${agencyPrice}/mo for Agency, or $0 self-hosted.`}
      tone="muted"
    >
      <VsComparisonTable
        competitorName="Gleap"
        labelHeader="Your team"
        rows={planMatchRows}
        footnote={`Each row is the cheapest plan of each tool that covers the team. Gleap's yearly prices are per month, billed yearly. Kai, Gleap's AI agent, is not in any plan: it draws on a prepaid balance, and the 7-day trial includes ${usd(otherPrices.trialAiCredit.amount)} of AI credit. Checked on gleap.ai/pricing on December 10, 2026.`}
      />

      <div className="mt-10">
        <VsActions
          signupLabel="Start hosted, free"
          githubLabel="Self-host from GitHub"
        />
      </div>
    </VsSection>
  );
}
