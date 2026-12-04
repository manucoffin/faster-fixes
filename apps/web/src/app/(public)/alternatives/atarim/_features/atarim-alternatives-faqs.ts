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
  ATARIM_ALTERNATIVES_CHECKED_ON,
  atarimAiCredits,
  atarimPro,
} from "../_helpers/atarim-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { standard: bugherdStandard } = COMPETITOR_PRICES.bugherd.plans;
const { starter: markerIoStarter } = COMPETITOR_PRICES.markerIo.plans;
const { pro: feedbucketPro } = COMPETITOR_PRICES.feedbucket.plans;

const atarimProYearly = formatAmount(
  atarimPro.billedYearlyAmount,
  atarimPro.currency,
);

// The /vs/atarim FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const atarimAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Atarim alternative?",
    answer:
      "It depends on who fixes the bugs. For developer teams that ship fixes through GitHub, Linear, Jira or an AI coding agent, FasterFixes covers it from $0. Agencies with non-technical clients who want a simple pin-and-board flow pick BugHerd. Teams that live in Jira or Linear pick Marker.io, and agencies that review PDFs and videos as well as websites pick Markup.io.",
  },
  {
    question: "Is there a free Atarim alternative?",
    answer: `Yes. FasterFixes has a free plan (${free.projects} project, ${free.feedbacks} feedback items, ${free.seats} member) with no time limit, and is free to self-host with no limit at all. Ruttl has a free plan for 1 project and 5 pages, and Userback's free plan covers 2 seats with a 7-day history. Atarim's own free plan covers 1 project and 200 AI credits that do not renew.`,
  },
  {
    question: "Is there an open-source or self-hosted Atarim alternative?",
    answer:
      "FasterFixes is the only open-source option on this list. The dashboard, API and MCP server are licensed under AGPL-3.0, and the widget packages under MIT. You deploy the whole stack on your own infrastructure, connect your own database and own all your feedback data. Atarim, like every other tool here, is cloud-only.",
  },
  {
    question: "How much does Atarim cost in 2027?",
    answer: `Atarim has a free plan for 1 project with 200 AI credits, granted once. ${atarimPro.name} is ${formatPrice(atarimPro)} a month, or ${atarimProYearly} a month billed yearly, for up to ${atarimPro.seats} seats and ${atarimPro.projects.toLocaleString("en-US")} projects, with 5,000 AI credits a month. Extra credits cost ${formatPrice(atarimAiCredits)} per 1,000, and Enterprise is priced on request. Prices were checked on Atarim's pricing page in ${ATARIM_ALTERNATIVES_CHECKED_ON}.`,
  },
  {
    question: "Which Atarim alternative is cheapest for a small agency?",
    answer: `For a team of up to five, FasterFixes Pro is $${proPrice} a month, or $0 self-hosted. Feedbucket Pro is ${formatPrice(feedbucketPro)} a month for ${feedbucketPro.seats} members, BugHerd ${bugherdStandard.name} ${formatPrice(bugherdStandard)} for ${bugherdStandard.seats} and Marker.io ${markerIoStarter.name} ${formatPrice(markerIoStarter)} for ${markerIoStarter.seats} seats. Atarim's flat ${formatPrice(atarimPro)} becomes the better deal as the team grows, since it covers up to ${atarimPro.seats} seats.`,
  },
  {
    question: "Which Atarim alternative works on WordPress?",
    answer:
      "All of them. BugHerd ships a WordPress plugin, like Atarim. FasterFixes, Marker.io, Feedbucket and Userback install with one script tag, which you can add from your theme or a header snippet plugin. Markup.io and Ruttl can load the site from its URL, with nothing to install.",
  },
];
