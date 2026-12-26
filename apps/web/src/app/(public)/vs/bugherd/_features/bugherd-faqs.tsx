import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatBilledYearly,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { Route } from "next";
import type { VsFaqItem } from "../../_features/vs-faq-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

const { standard, studio, premium } = COMPETITOR_PRICES.bugherd.plans;
const { extraSeat } = COMPETITOR_PRICES.bugherd.otherPrices;

const standardMonthly = formatPublishedPrice(standard, "/month");
const standardYearly = formatBilledYearly(standard);
const extraSeatMonthly = formatPublishedPrice(extraSeat, "/month");
const studioMonthly = formatPublishedPrice(studio, "/month");
const premiumMonthly = formatPublishedPrice(premium, "/month");
const freePlanSummary = `${freePlan.projects} project, up to ${freePlan.feedbacks} feedback items, ${freePlan.seats} team member`;

export const bugherdFaqs: VsFaqItem[] = [
  {
    question: "Is there an open-source alternative to BugHerd?",
    answer: `Yes. FasterFixes is open source: the dashboard under AGPL-3.0 and the widget packages under MIT. Self-host it for free, or use the hosted Free plan (${freePlanSummary}).`,
  },
  {
    question: "How much does BugHerd cost for a team of five?",
    answer: `BugHerd ${standard.name} covers ${standard.seats} members at ${standardMonthly}, or ${standardYearly}/month billed yearly. Each extra user adds ${extraSeatMonthly}. ${studio.name} covers ${studio.seats} members at ${studioMonthly} and ${premium.name} ${premium.seats} at ${premiumMonthly}. FasterFixes is $0 self-hosted, or $${proPrice}/month hosted for up to ${proPlan.seats} members.`,
  },
  {
    question: "Does BugHerd have a free plan?",
    answer: `No. BugHerd offers a 7-day trial, then paid plans from ${standardMonthly}. FasterFixes is free to self-host and has a permanent hosted Free plan (${freePlanSummary}).`,
  },
  {
    question: "Can I self-host FasterFixes?",
    answer:
      "Yes. The stack is Next.js, Postgres, Inngest, and R2 or S3-compatible storage. Deploy on your own infrastructure and run it without a FasterFixes hosted account.",
    link: {
      lead: "Full instructions in the",
      href: "/docs/self-hosting" as Route,
      label: "self-hosting guide",
    },
  },
  {
    question: "What does the MCP integration do?",
    answer:
      "@fasterfixes/mcp exposes your open feedback to Claude Code, Cursor, Codex, or any MCP-compatible agent, with the model you choose. The agent lists unresolved feedback, reads its technical context (URL, DOM selector, React component path, browser, viewport), applies a fix, and marks the item resolved. BugHerd has an MCP server too, on every plan. The difference is what the agent reads: on FasterFixes, logs and a Recording come with each report on every plan, and the server can run on your own instance.",
    link: {
      lead: "See",
      href: "/docs/mcp/setup" as Route,
      label: "MCP setup",
    },
  },
  {
    question: "Does FasterFixes have a kanban board?",
    answer:
      "Yes. The team dashboard includes a drag-and-drop kanban view. What FasterFixes does not have today is a client-facing task board (BugHerd's Premium plan does). It is on the roadmap.",
  },
  {
    question: "How do I move my BugHerd data over?",
    answer:
      "BugHerd supports CSV, XML, and JSON exports from all plans. Hand the export to your AI agent: the @fasterfixes/mcp create_feedbacks tool bulk-imports the items into FasterFixes, preserving original timestamps and attributing them to a named reviewer.",
  },
  {
    question:
      "Does FasterFixes integrate with GitHub, Linear, Jira, and Trello like BugHerd does?",
    answer:
      "Yes. Each feedback item becomes a GitHub issue, Linear issue, Jira issue, or Trello card with the screenshot, component path, selector, and environment. Status syncs both ways: resolving it on one side resolves it on the other. A feedback can be linked to all four at once.",
    link: {
      lead: "See the",
      href: "/docs/integrations/github" as Route,
      label: "integration docs",
    },
  },
];
