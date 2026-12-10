import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatAmount } from "@/app/(public)/_helpers/format-competitor-price";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import {
  NARRATED_RECORDING_NOTE,
  NARRATED_RECORDING_ROW_LABEL,
} from "../../_features/vs-narrated-recording";
import { VsSection } from "../../_features/vs-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;

const { plans, otherPrices } = COMPETITOR_PRICES.gleap;
const { hobby, team } = plans;
const usd = (amount: number) => formatAmount(amount, "USD");

const rows: VsComparisonRow[] = [
  {
    label: "License",
    cells: ["AGPL-3.0 app · MIT widget", "Proprietary · open-source SDKs"],
  },
  {
    label: "Self-hostable",
    cells: [
      { type: "yes", note: "Next.js, Postgres, Inngest, R2/S3" },
      { type: "no", note: "Cloud only, EU or US hosting" },
    ],
  },
  {
    label: "Pricing model",
    cells: [
      `Flat per workspace · free, $${proPrice}/mo, $${agencyPrice}/mo`,
      `By plan · ${hobby.name} ${usd(hobby.billedYearlyAmount)}/mo, ${team.name} ${usd(team.billedYearlyAmount)}/mo billed yearly · AI on top`,
    ],
  },
  {
    label: `Cost for a ${proSeats}-person team`,
    cells: [
      `$0 self-hosted · $${proPrice}/mo hosted Pro`,
      `${team.name} · ${usd(team.amount)}/mo, ${usd(team.billedYearlyAmount)}/mo billed yearly`,
    ],
  },
  {
    label: "Free plan",
    cells: [
      {
        type: "yes",
        note: `${freePlan.projects} project · ${freePlan.feedbacks} items · forever`,
      },
      {
        type: "no",
        note: `7-day trial · card required · ${usd(otherPrices.trialAiCredit.amount)} AI credit`,
      },
    ],
  },
  {
    label: "Client account needed",
    cells: [
      { type: "no", note: "Clients comment with no account or extension" },
      { type: "partial", note: "Built for your product's own users" },
    ],
  },
  {
    label: "Live chat and inbox",
    cells: [{ type: "no" }, { type: "yes", note: "Every plan" }],
  },
  {
    label: "AI support agent",
    cells: [{ type: "no" }, { type: "yes", note: "Kai · prepaid AI balance" }],
  },
  {
    label: "AI coding agent",
    cells: [
      { type: "yes", note: "Your own: Claude Code, Cursor, Codex" },
      { type: "yes", note: `Kai Code, hosted · ${team.name} and up` },
    ],
  },
  {
    label: "MCP server",
    cells: [
      { type: "yes", note: "Feedback with its context · every plan" },
      { type: "yes", note: "Higher limits on Pro and Enterprise" },
    ],
  },
  {
    label: "Help center",
    cells: [{ type: "no" }, { type: "yes", note: `${team.name} and up` }],
  },
  {
    label: "Surveys and product tours",
    cells: [{ type: "no" }, { type: "yes", note: `${team.name} and up` }],
  },
  {
    label: "Public roadmap",
    cells: [{ type: "no" }, { type: "yes" }],
  },
  {
    label: "Web install",
    cells: [
      "Script tag · React, Vue, Angular, Svelte packages",
      "JavaScript SDK",
    ],
  },
  {
    label: "Mobile SDKs",
    cells: [
      { type: "no", note: "Web only" },
      {
        type: "yes",
        note: "iOS, Android · React Native, Flutter, Capacitor",
      },
    ],
  },
  {
    label: "React component tree capture",
    cells: [{ type: "yes", note: "On React sites" }, { type: "no" }],
  },
  {
    label: "Console logs and network requests",
    cells: [
      { type: "yes", note: "Every plan" },
      { type: "yes", note: "Every plan" },
    ],
  },
  {
    label: "Session replay",
    cells: [
      { type: "yes", note: "Last minute before each Feedback · every plan" },
      { type: "yes", note: `${team.name} and up` },
    ],
  },
  {
    label: NARRATED_RECORDING_ROW_LABEL,
    cells: [
      { type: "yes", note: NARRATED_RECORDING_NOTE },
      { type: "partial", note: "Screen recording · voice not documented" },
    ],
  },
  {
    label: "Video review (uploaded videos)",
    cells: [
      { type: "yes", note: "Timestamped · area on the frame" },
      { type: "no" },
    ],
  },
  {
    label: "Issue tracker sync",
    cells: [
      {
        type: "yes",
        note: "GitHub, Linear, Jira, Trello · two-way, every paid plan",
      },
      {
        type: "yes",
        note: `Jira, Linear, GitHub and more · ${team.name} and up, none on ${hobby.name}`,
      },
    ],
  },
  {
    label: "Slack notifications",
    cells: [
      { type: "yes", note: "New feedback + live status, per project" },
      { type: "yes", note: `${team.name} and up` },
    ],
  },
  {
    label: "SSO",
    cells: [{ type: "no" }, { type: "yes", note: "Enterprise only" }],
  },
];

export function GleapComparisonSection() {
  return (
    <VsSection
      eyebrow="Compare"
      title="Feature by feature: FasterFixes vs Gleap"
      intro="Side by side, from each product's public documentation. Gleap wins every support row. FasterFixes wins on self-hosting, a flat price, and the code context a client report carries to your coding agent."
    >
      <VsComparisonTable
        competitorName="Gleap"
        rows={rows}
        footnote="Pricing and feature availability as publicly listed on each vendor's website. Last updated December 10, 2026."
      />
    </VsSection>
  );
}
