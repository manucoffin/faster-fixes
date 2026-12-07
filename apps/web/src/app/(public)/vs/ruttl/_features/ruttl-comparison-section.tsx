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

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

const { pro } = COMPETITOR_PRICES.ruttl.plans;
const teamSize = 5;
const ruttlTeamMonthly = formatAmount(pro.amount * teamSize, pro.currency);

const keyDifferences: VsPoint[] = [
  {
    title: "Open source and self-hostable",
    body: "FasterFixes ships as an AGPL-3.0 application with an MIT widget, and runs on infrastructure you control. Ruttl is proprietary and cloud-only.",
  },
  {
    title: "Flat price, not per user",
    body: `FasterFixes is $0 self-hosted, or $${proPrice}/month hosted for ${proPlan.seats} members. Ruttl ${pro.name} is ${formatPublishedPrice(pro, "/user/month")}, so the same team pays ${ruttlTeamMonthly}/month and every added reviewer raises it.`,
  },
  {
    title: "Feedback your coding agent can read",
    body: "The MCP server hands each report to Claude Code, Cursor or Codex, with the DOM selector, component path, console and network logs. Ruttl documents no MCP server: its AI stays in the dashboard, as comment sentiment analysis.",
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
      { type: "yes", note: "Next.js, Postgres, S3-compatible storage" },
      { type: "no", note: "Cloud only" },
    ],
  },
  {
    label: "Free plan",
    cells: [
      `Hosted Free · ${freePlan.projects} project, ${freePlan.feedbacks} feedback items`,
      "Basic · a single project, 5 pages, 10 comments, 1 GB",
    ],
  },
  {
    label: "Pricing model",
    cells: [
      "Free self-host · flat hosted plans",
      `Per user · ${formatPublishedPrice(pro, "/user/month")} · Business on request`,
    ],
  },
  {
    label: "Cost for a 5-person team",
    cells: [
      `$0 self-host · $${proPrice}/mo hosted Pro`,
      `${ruttlTeamMonthly}/mo ${pro.name}`,
    ],
  },
  {
    label: "Bring your own AI agent (MCP)",
    cells: [
      { type: "yes", note: "Claude Code, Cursor, Codex · any model" },
      { type: "no", note: "None documented" },
    ],
  },
  {
    label: "AI in the dashboard",
    cells: [
      { type: "no" },
      { type: "yes", note: "Comment sentiment analysis" },
    ],
  },
  {
    label: "Chrome extension",
    cells: [
      { type: "no", note: "Script tag or framework package" },
      {
        type: "partial",
        note: "Optional · recommended for password-protected pages",
      },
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
    label: "Console and network logs",
    cells: [{ type: "yes" }, { type: "no" }],
  },
  {
    label: "Session replay",
    cells: [
      { type: "yes", note: "Last minute before each feedback · all plans" },
      { type: "no" },
    ],
  },
  {
    label: NARRATED_RECORDING_ROW_LABEL,
    cells: [
      { type: "yes", note: NARRATED_RECORDING_NOTE },
      { type: "yes", note: "Screen and camera video comments · no transcript" },
    ],
  },
  {
    label: "Video review (uploaded videos)",
    cells: [
      { type: "yes", note: "Timestamped · area on the frame" },
      { type: "yes", note: "Timestamped comments" },
    ],
  },
  {
    label: "Live CSS editing",
    cells: [
      { type: "no" },
      { type: "yes", note: "Edit the live page, copy the CSS" },
    ],
  },
  {
    label: "Device previews",
    cells: [
      { type: "no", note: "Viewport captured with each report" },
      { type: "yes", note: `15 device sizes · ${pro.name} and Business` },
    ],
  },
  {
    label: "Feedback on images and PDFs",
    cells: [{ type: "no" }, { type: "yes" }],
  },
  {
    label: "Client guest access (no account)",
    cells: [{ type: "yes" }, { type: "yes", note: "Through a share link" }],
  },
  {
    label: "GitHub and Linear sync",
    cells: [{ type: "yes", note: "Bidirectional" }, { type: "no" }],
  },
  {
    label: "Jira and Trello sync",
    cells: [
      { type: "yes", note: "Bidirectional · workflow-state aware" },
      { type: "partial", note: "One-way push" },
    ],
  },
  {
    label: "Slack notifications",
    cells: [
      { type: "yes", note: "New feedback + live status, per project" },
      { type: "yes", note: "Project notifications · one-way" },
    ],
  },
  {
    label: "Custom branding",
    cells: [
      WHITE_LABEL_CELL,
      { type: "yes", note: "Custom domain and brand colors on higher plans" },
    ],
  },
];

export function RuttlComparisonSection() {
  return (
    <VsSection
      eyebrow="Compare"
      title="FasterFixes vs Ruttl: feature comparison"
      intro="Three differences decide most switches. The table covers the rest, based on each product's public documentation and pricing page."
      tone="muted"
      className="border-t"
    >
      <VsPointGrid points={keyDifferences} className="md:grid-cols-3" />
      <div className="mt-16">
        <VsComparisonTable
          competitorName="Ruttl"
          rows={rows}
          footnote="Pricing and feature availability as publicly listed on each vendor's website. Last updated Dec 5, 2026."
        />
      </div>
    </VsSection>
  );
}
