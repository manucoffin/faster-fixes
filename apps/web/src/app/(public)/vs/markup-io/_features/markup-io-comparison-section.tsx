import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import Link from "next/link";
import {
  type VsComparisonRow,
  VsComparisonTable,
} from "../../_features/vs-comparison-table";
import {
  NARRATED_RECORDING_NOTE,
  NARRATED_RECORDING_ROW_LABEL,
} from "../../_features/vs-narrated-recording";
import { COMPETITOR_PRICES } from "../../../_helpers/competitor-prices";
import { formatPrice } from "../../../_helpers/format-competitor-price";
import { SectionBody } from "../../../features/_components/section-body";
import { VsSection } from "../../_features/vs-section";
import { markupIoPricesCheckedOn } from "../_helpers/markup-io-prices";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { pro: markupIoPro, business } = COMPETITOR_PRICES.markupIo.plans;

const rows: VsComparisonRow[] = [
  {
    label: "License",
    cells: ["AGPL-3.0 / MIT", "Proprietary"],
  },
  {
    label: "Self-hosting",
    cells: [
      { type: "yes", note: "Vercel, Railway, a VPS" },
      { type: "no", note: "Cloud-only" },
    ],
  },
  {
    label: "Pricing model",
    cells: [
      `$0 self-hosted / $${proPrice}/mo Pro (up to ${proPlan.seats} members)`,
      `${formatPrice(markupIoPro)}/mo Pro / ${formatPrice(business)}/mo Business / Enterprise custom`,
    ],
  },
  {
    label: "Free plan",
    cells: [
      { type: "yes", note: "Free forever: self-hosted or hosted" },
      { type: "no", note: "Removed January 2025" },
    ],
  },
  {
    label: "Integrations (GitHub, Linear, Jira, Trello)",
    cells: [
      {
        type: "yes",
        note: `GitHub, Linear, Jira, Trello included from $${proPrice}/mo`,
      },
      { type: "no", note: "No native sync · Slack and Zapier only" },
    ],
  },
  {
    label: "Trello sync",
    cells: [
      { type: "yes", note: "Bidirectional · status follows the mapped lists" },
      { type: "no", note: "Zapier only" },
    ],
  },
  {
    label: "Slack notifications",
    cells: [
      { type: "yes", note: "New feedback + live status, per project" },
      { type: "yes", note: "Comment alerts to DM or channel" },
    ],
  },
  {
    label: "MCP server (Claude Code / Cursor)",
    cells: [
      { type: "yes", note: "Claude Code, Cursor, Codex" },
      { type: "no" },
    ],
  },
  {
    label: "React component tree capture",
    cells: [
      { type: "yes", note: "Component name, props, DOM selector" },
      { type: "no" },
    ],
  },
  {
    label: "Chrome extension required",
    cells: [
      { type: "no", note: "In-page widget" },
      { type: "yes", note: "For auth-gated & localhost URLs" },
    ],
  },
  {
    label: "Client guest access (no account)",
    cells: [{ type: "yes" }, { type: "yes" }],
  },
  {
    label: "Video review (uploaded videos)",
    cells: [
      { type: "yes", note: "Timestamped · area on the frame" },
      { type: "yes", note: "Timestamped comments" },
    ],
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
    cells: [{ type: "yes", note: NARRATED_RECORDING_NOTE }, { type: "no" }],
  },
  {
    label: "React package",
    cells: [
      { type: "yes", note: "Plus a script tag for any site" },
      { type: "no", note: "Generic browser tool" },
    ],
  },
];

export function MarkupIoComparisonSection() {
  return (
    <VsSection
      tone="muted"
      title="Markup.io vs FasterFixes: feature by feature"
      intro="Read the table by row. The rows that decide the project are the ones about what the report carries and where it lands."
    >
      <VsComparisonTable
        competitorName="Markup.io"
        rows={rows}
        footnote={`Markup.io pricing and features as listed on its website, checked ${markupIoPricesCheckedOn}.`}
      />
      <SectionBody className="mt-4 max-w-3xl text-sm">
        <p>
          Comparing more than one tool? See{" "}
          <Link href="/alternatives/markup-io">all Markup.io alternatives</Link>
          .
        </p>
      </SectionBody>
    </VsSection>
  );
}
