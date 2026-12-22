import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import {
  NARRATED_RECORDING_NOTE,
  NARRATED_RECORDING_ROW_LABEL,
} from "../../_features/vs-narrated-recording";
import { VsSection } from "../../_features/vs-section";
import { WHITE_LABEL_CELL } from "../../_features/vs-white-label";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

const { standard, premium } = COMPETITOR_PRICES.bugherd.plans;
const { extraSeat } = COMPETITOR_PRICES.bugherd.otherPrices;

const keyDifferences: VsPoint[] = [
  {
    title: "Open source and self-hostable",
    body: "FasterFixes is open source under AGPL-3.0 and runs on your own infrastructure, so client feedback never leaves it. BugHerd is closed-source and cloud-only.",
  },
  {
    title: "Flat price, not per seat",
    body: `FasterFixes is $0 self-hosted, or $${proPrice}/month hosted for ${proPlan.seats} members. BugHerd ${standard.name} is ${formatPublishedPrice(standard, "/month")} for ${standard.seats} members, plus ${formatPublishedPrice(extraSeat, "/month")} per extra user.`,
  },
  {
    title: "Debug context on every plan",
    body: `Console logs, network requests and a Recording of the last minute reach your developers, and your coding agent over MCP, on every plan. BugHerd also has an MCP server, but keeps console logs and session replay for ${premium.name}, at ${formatPublishedPrice(premium, "/month")}.`,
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
    cells: [{ type: "yes" }, { type: "no" }],
  },
  {
    label: "Pricing model",
    cells: [
      "Free self-host · flat hosted plans",
      `Per-seat tiers · ${formatPublishedPrice(extraSeat, "/extra user/month")} (monthly billing)`,
    ],
  },
  {
    label: "Cost for a 5-person team",
    cells: [
      `$0 self-host · $${proPrice}/mo hosted Pro`,
      `${formatPublishedPrice(standard, "/mo")} Standard (${formatAmount(standard.billedYearlyAmount, standard.currency)}/mo annual)`,
    ],
  },
  {
    label: "Bring your own AI agent (MCP)",
    cells: [
      { type: "yes", note: "Claude Code, Cursor, Codex · any model" },
      { type: "yes", note: "Claude Code, Cursor, Codex · all plans" },
    ],
  },
  {
    label: "AI assistant in the dashboard",
    cells: [
      { type: "no" },
      { type: "yes", note: "BugHerd AI · Beta · bundled" },
    ],
  },
  {
    label: "Stack support",
    cells: [
      "Any stack · script tag, or React, Vue, Angular and Svelte packages",
      "Any stack · JS tag or Chrome extension",
    ],
  },
  {
    label: "Chrome extension",
    cells: [{ type: "no" }, { type: "yes" }],
  },
  {
    label: "React component tree capture",
    cells: [{ type: "yes", note: "On React sites" }, { type: "no" }],
  },
  {
    label: "Auto context (screenshot, URL, DOM, browser)",
    cells: [{ type: "yes" }, { type: "yes" }],
  },
  {
    label: "Kanban board (team)",
    cells: [{ type: "yes" }, { type: "yes" }],
  },
  {
    label: "Client-facing task board",
    cells: [
      { type: "no", note: "On the roadmap" },
      { type: "yes", note: "Premium plan and above" },
    ],
  },
  {
    label: NARRATED_RECORDING_ROW_LABEL,
    cells: [
      { type: "yes", note: NARRATED_RECORDING_NOTE },
      {
        type: "yes",
        note: "Screen video with voice · up to 1 minute · all plans",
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
    label: "Session replay",
    cells: [
      { type: "yes", note: "Last minute before each feedback · all plans" },
      {
        type: "yes",
        note: "Last 40 seconds before the report · Premium plan and above",
      },
    ],
  },
  {
    label: "Feedback on Figma, PDFs, images",
    cells: [{ type: "no" }, { type: "yes" }],
  },
  {
    label: "GitHub issue sync",
    cells: [{ type: "yes", note: "Bidirectional" }, { type: "yes" }],
  },
  {
    label: "Linear two-way sync",
    cells: [
      { type: "yes", note: "Bidirectional · workflow-state aware" },
      { type: "yes", note: "Premium plan and above" },
    ],
  },
  {
    label: "Trello sync",
    cells: [
      { type: "yes", note: "Bidirectional · status follows the mapped lists" },
      { type: "yes", note: "All plans" },
    ],
  },
  {
    label: "Project management integrations",
    cells: [
      "GitHub, Linear, Jira, Trello · more coming",
      "Trello, GitHub, Slack on all plans · Jira, Linear, Asana, ClickUp, Monday.com from Premium",
    ],
  },
  {
    label: "Slack notifications",
    cells: [
      { type: "yes", note: "New feedback + live status, per project" },
      { type: "yes", note: "New tasks, comments, archived · one-way" },
    ],
  },
  {
    label: "Custom branding",
    cells: [WHITE_LABEL_CELL, { type: "yes", note: "Premium plan and above" }],
  },
  {
    label: "SSO",
    cells: [{ type: "no" }, { type: "yes", note: "Custom plan only" }],
  },
];

export function BugherdComparisonSection() {
  return (
    <VsSection
      eyebrow="Compare"
      title="FasterFixes vs BugHerd: feature comparison"
      intro="Three differences decide most switches. The table covers the rest, based on each product's public documentation and pricing page."
      tone="muted"
      className="border-t"
    >
      <VsPointGrid points={keyDifferences} className="md:grid-cols-3" />
      <div className="mt-16">
        <VsComparisonTable
          competitorName="BugHerd"
          rows={rows}
          footnote="Pricing and feature availability as publicly listed on each vendor's website. Last updated Dec 22, 2026."
        />
      </div>
    </VsSection>
  );
}
