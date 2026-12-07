import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  EXCHANGE_RATE_NOTE,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import {
  NARRATED_RECORDING_NOTE,
  NARRATED_RECORDING_ROW_LABEL,
} from "../../_features/vs-narrated-recording";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import { VsSection } from "../../_features/vs-section";
import { WHITE_LABEL_CELL } from "../../_features/vs-white-label";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

const { starter, growth, premium } = COMPETITOR_PRICES.usersnap.plans;

const keyDifferences: VsPoint[] = [
  {
    title: "Open source and self-hostable",
    body: "FasterFixes ships as an AGPL-3.0 application with an MIT widget, and runs on infrastructure you control. Usersnap is proprietary and cloud-only.",
  },
  {
    title: "Flat price, not project tiers",
    body: `FasterFixes is $0 self-hosted, or $${proPrice}/month hosted for ${proPlan.seats} members and ${proPlan.projects} projects. Usersnap sizes its plans by projects: the same team needs ${growth.name}, at ${formatPublishedPrice(growth, "/month")}.`,
  },
  {
    title: "Feedback your coding agent can fix",
    body: "Claude Code, Cursor or Codex read each report over MCP, with the DOM selector, console and network logs, then set its Status. Usersnap's MCP server is built for product analysis: it searches feedback but cannot edit it.",
  },
];

const rows: VsComparisonRow[] = [
  {
    label: "License",
    cells: ["AGPL-3.0 app · MIT widget", "Proprietary"],
  },
  {
    label: "Public source code",
    cells: [{ type: "yes" }, { type: "no" }],
  },
  {
    label: "Self-hostable",
    cells: [
      { type: "yes", note: "Next.js, Postgres, Inngest, R2/S3" },
      { type: "no", note: "Cloud-only" },
    ],
  },
  {
    label: "Free plan",
    cells: [
      {
        type: "yes",
        note: `${freePlan.projects} project · ${freePlan.feedbacks} items · forever`,
      },
      { type: "no", note: "Free trial, plus a free month of Premium" },
    ],
  },
  {
    label: "Pricing model",
    cells: [
      `Flat per workspace · free, $${proPrice}/mo, $${agencyPrice}/mo`,
      `Tiered by project count · ${formatPublishedPrice(starter, "/mo")} ${starter.name} to ${formatPublishedPrice(premium, "/mo")} ${premium.name}`,
    ],
  },
  {
    label: "Cost for a 5-person team",
    cells: [
      `$0 self-host · $${proPrice}/mo hosted Pro`,
      `${formatPublishedPrice(growth, "/mo")} ${growth.name} · ${starter.name} has ${starter.seats} seats`,
    ],
  },
  {
    label: "Stack support",
    cells: [
      "Any stack · script tag, or React, Vue, Angular and Svelte packages",
      "Any stack · JS snippet, browser extension",
    ],
  },
  {
    label: "Browser extension",
    cells: [
      { type: "no", note: "The widget runs on the site" },
      { type: "yes", note: "All plans" },
    ],
  },
  {
    label: "Auto context (screenshot, URL, browser)",
    cells: [{ type: "yes" }, { type: "yes" }],
  },
  {
    label: "DOM selector capture",
    cells: [{ type: "yes" }, { type: "no" }],
  },
  {
    label: "React component tree capture",
    cells: [{ type: "yes", note: "On React sites" }, { type: "no" }],
  },
  {
    label: "Console logs",
    cells: [
      { type: "yes", note: "With network requests · all plans" },
      { type: "yes", note: "Browser errors · all plans" },
    ],
  },
  {
    label: "Session replay",
    cells: [
      { type: "yes", note: "Last minute before each feedback · all plans" },
      { type: "no", note: "Manual screen recording only" },
    ],
  },
  {
    label: NARRATED_RECORDING_ROW_LABEL,
    cells: [
      { type: "yes", note: NARRATED_RECORDING_NOTE },
      {
        type: "yes",
        note: "Screen video, voice optional · up to 3 minutes · no desktop Safari",
      },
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
    label: "Bring your own AI agent (MCP)",
    cells: [
      {
        type: "yes",
        note: "Selector, Screenshot, Recording, console, network · sets Status",
      },
      {
        type: "yes",
        note: "Searches feedback, creates and updates opportunities · cannot edit feedback",
      },
    ],
  },
  {
    label: "AI in the dashboard",
    cells: [
      { type: "no" },
      {
        type: "yes",
        note: "AI chat on all plans · topics and sentiment from Professional",
      },
    ],
  },
  {
    label: "In-app surveys",
    cells: [
      { type: "no" },
      { type: "yes", note: "Targeting and logic · all plans" },
    ],
  },
  {
    label: "Public roadmap and idea voting",
    cells: [{ type: "no" }, { type: "yes", note: "Professional and up" }],
  },
  {
    label: "Two-way tracker sync",
    cells: [
      { type: "yes", note: "GitHub, Linear, Jira, Trello · Pro and up" },
      {
        type: "yes",
        note: "Jira, Azure DevOps, Asana, Linear · all plans",
      },
    ],
  },
  {
    label: "Other integrations",
    cells: ["Slack, webhooks", "50+, including Slack, Zendesk and Salesforce"],
  },
  {
    label: "Custom branding",
    cells: [WHITE_LABEL_CELL, { type: "yes", note: "Premium and Enterprise" }],
  },
  {
    label: "SSO",
    cells: [{ type: "no" }, { type: "yes", note: "Enterprise plan only" }],
  },
];

export function UsersnapComparisonSection() {
  return (
    <VsSection
      eyebrow="Compare"
      title="FasterFixes vs Usersnap: feature comparison"
      intro="Three differences decide most switches. The table covers the rest, based on each product's public documentation and pricing page."
      tone="muted"
      className="border-t"
    >
      <VsPointGrid points={keyDifferences} className="md:grid-cols-3" />
      <div className="mt-16">
        <VsComparisonTable
          competitorName="Usersnap"
          rows={rows}
          footnote={`Pricing and feature availability as publicly listed on each vendor's website. Last updated Dec 7, 2026. ${EXCHANGE_RATE_NOTE}`}
        />
      </div>
    </VsSection>
  );
}
