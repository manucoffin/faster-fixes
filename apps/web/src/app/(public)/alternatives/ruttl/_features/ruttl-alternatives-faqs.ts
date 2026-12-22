import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { VsFaqItem } from "../../../vs/_features/vs-faq-section";
import {
  RUTTL_ALTERNATIVES_CHECKED_ON,
  RUTTL_TEAM_SIZE,
  ruttlPro,
  ruttlTeamMonthly,
} from "../_helpers/ruttl-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const { standard: bugherdStandard } = COMPETITOR_PRICES.bugherd.plans;
const { starter: markerIoStarter } = COMPETITOR_PRICES.markerIo.plans;
const userbackBusiness = COMPETITOR_PRICES.userback.plans.business;
const ruttlTeamYearly = formatAmount(
  ruttlPro.amount * RUTTL_TEAM_SIZE * 12,
  "USD",
);

// The /vs/ruttl FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const ruttlAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Ruttl alternative?",
    answer: `It depends on who fixes the bug. For developer teams, FasterFixes: each report arrives with the DOM selector, console logs and a Recording, and reaches GitHub, Linear, Jira, Trello or your coding agent. For a client-facing task board, BugHerd at ${formatPrice(bugherdStandard)} a month for ${bugherdStandard.seats} members. Past two reviewers, Ruttl's per-user price makes most alternatives cheaper.`,
  },
  {
    question: "Is there a free Ruttl alternative?",
    answer: `Yes. FasterFixes has a hosted Free plan (${free.projects} project, ${free.feedbacks} feedback items, ${free.seats} member) with no time limit, and is free to self-host at any team size. Userback's free plan covers 2 seats and 2 projects, with feedback kept for 7 days. Atarim's free plan is 1 project and 200 AI credits, once. BugHerd, Marker.io, Feedbucket, Gleap and Usersnap have no free plan.`,
  },
  {
    question: "Which Ruttl alternative can you self-host?",
    answer:
      "Only FasterFixes on this list. The dashboard, API and MCP server are licensed under AGPL-3.0 and the widget packages under MIT: you deploy the whole stack on your own infrastructure, with your own database. Ruttl is cloud only, and so is every other tool compared here.",
  },
  {
    question: "How much does Ruttl cost in 2027?",
    answer: `Ruttl Pro is ${formatPrice(ruttlPro)} per user per month, so ${RUTTL_TEAM_SIZE} people pay ${ruttlTeamMonthly} a month, or ${ruttlTeamYearly} a year. Business is priced on request. The Basic plan is free with 1 project, 5 pages and 1 GB of storage. Ruttl publishes no annual price. Prices were checked on Ruttl's pricing page in ${RUTTL_ALTERNATIVES_CHECKED_ON}.`,
  },
  {
    question: "How does Ruttl compare to BugHerd and Marker.io?",
    answer: `Ruttl is the cheapest of the three for one or two reviewers, and the only one that reviews uploaded video. BugHerd is ${formatPrice(bugherdStandard)} a month for ${bugherdStandard.seats} members and adds a Kanban board, with PDF, image and Figma review. Marker.io starts at ${formatPrice(markerIoStarter)} a month for ${markerIoStarter.seats} seats and adds console logs, network requests and session replay on Team.`,
  },
  {
    question:
      "Which Ruttl alternative syncs with GitHub, Linear and Jira both ways?",
    answer: `FasterFixes Pro syncs GitHub, Linear, Jira and Trello both ways, at $${proPrice} a month for ${proSeats} members. Marker.io syncs Jira, Linear and GitHub two ways, Jira from Team. Userback's two-way Jira and ClickUp sync starts on ${userbackBusiness.name}, at ${formatPrice(userbackBusiness)} a month. Ruttl sends Jira and Trello cards one way and has no GitHub or Linear integration.`,
  },
];
