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
  BUGHERD_ALTERNATIVES_CHECKED_ON,
  bugherdExtraSeat,
  bugherdPremium,
  bugherdStandard,
  bugherdStudio,
} from "../_helpers/bugherd-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { starter: markerIoStarter, team: markerIoTeam } =
  COMPETITOR_PRICES.markerIo.plans;
const userbackBusiness = COMPETITOR_PRICES.userback.plans.business;

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

// The /vs/bugherd FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const bugherdAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best BugHerd alternative?",
    answer:
      "It depends on your team and workflow. For dev agencies that want feedback in GitHub, Linear, Jira or an AI coding agent, FasterFixes covers it from $0. Teams that live in Jira or Linear and want session replay tend to pick Marker.io. SaaS teams who want chat, bug reports and a roadmap on one bill pick Gleap.",
  },
  {
    question: "Is there a free BugHerd alternative?",
    answer: `Yes. FasterFixes has a free plan (${free.projects} project, ${free.feedbacks} feedback items, ${free.seats} member) with no time limit, and is free to self-host with no limit at all. Userback's free plan covers 2 projects, though feedback expires after 7 days. Atarim and Ruttl also have free tiers. BugHerd itself has no free plan, only a 7-day trial.`,
  },
  {
    question: "What is the best open-source BugHerd alternative?",
    answer:
      "FasterFixes is the only open-source option in this category. The dashboard, API and MCP server are licensed under AGPL-3.0, and the widget packages under MIT. You deploy the whole stack on your own infrastructure, connect your own database and own all your feedback data. No other tool on this list, BugHerd included, offers a self-hosted deployment.",
  },
  {
    question: "How much does BugHerd cost in 2027?",
    answer: `BugHerd has no free plan, only a 7-day trial. ${bugherdStandard.name} is ${formatPrice(bugherdStandard)} a month for ${bugherdStandard.seats} members, or ${yearly(bugherdStandard)} billed yearly. ${bugherdStudio.name} is ${formatPrice(bugherdStudio)} a month for ${bugherdStudio.seats} members, or ${yearly(bugherdStudio)} billed yearly. ${bugherdPremium.name} is ${formatPrice(bugherdPremium)} a month for ${bugherdPremium.seats} members, or ${yearly(bugherdPremium)} billed yearly. Each extra member costs ${formatPrice(bugherdExtraSeat)} a month, and client users are unlimited on every plan. Prices were checked on BugHerd's pricing page in ${BUGHERD_ALTERNATIVES_CHECKED_ON}.`,
  },
  {
    question: "What is the difference between BugHerd and Marker.io?",
    answer: `Both capture annotated screenshots with browser metadata, and neither charges for the clients who report. Marker.io adds session replay, console logs and network requests on ${markerIoTeam.name}, at ${formatPrice(markerIoTeam)} a month. BugHerd adds console logs and a replay of up to 40 seconds on ${bugherdPremium.name}, at ${formatPrice(bugherdPremium)}. BugHerd has a built-in Kanban task board, where Marker.io relies on your issue tracker. Marker.io starts at ${formatPrice(markerIoStarter)} a month for ${markerIoStarter.seats} seats, BugHerd at ${formatPrice(bugherdStandard)} for ${bugherdStandard.seats} members.`,
  },
  {
    question: "Which BugHerd alternative works best with GitHub and Linear?",
    answer: `FasterFixes Pro includes GitHub, Linear, Jira and Trello at $${proPrice} a month, with status synced both ways. Marker.io syncs with GitHub and Linear from Starter (${yearly(markerIoStarter)} a month billed yearly), but Jira needs Team (${yearly(markerIoTeam)} billed yearly). Userback's two-way Jira and ClickUp sync starts on Business (${yearly(userbackBusiness)} billed yearly). BugHerd itself keeps Linear and Jira for ${bugherdPremium.name}, at ${formatPrice(bugherdPremium)} a month.`,
  },
];
