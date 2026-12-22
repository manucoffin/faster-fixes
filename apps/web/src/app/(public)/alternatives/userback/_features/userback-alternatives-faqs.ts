import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { VsFaqItem } from "../../../vs/_features/vs-faq-section";
import {
  USERBACK_ALTERNATIVES_CHECKED_ON,
  userbackBusiness,
  userbackBusinessPlus,
  userbackExtraSeat,
  userbackExtraSeatBilledYearly,
  userbackTeam,
} from "../_helpers/userback-alternatives";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { starter: usersnapStarter, growth: usersnapGrowth } =
  COMPETITOR_PRICES.usersnap.plans;
const markerIoTeam = COMPETITOR_PRICES.markerIo.plans.team;

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

// The /vs/userback FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const userbackAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Userback alternative?",
    answer:
      "It depends on where your feedback has to go. For developer teams that ship fixes through GitHub, Linear, Jira or an AI coding agent, FasterFixes covers it from $0. Teams that live in Jira tend to pick Marker.io. Product teams who want Userback's surveys and feature boards without seat bundles will feel at home in Usersnap.",
  },
  {
    question: "Is there a free Userback alternative?",
    answer:
      "Yes. FasterFixes and Ruttl both have a permanent free plan, with limits. FasterFixes is the only one you can also self-host for free, with no limit on projects or feedback. Userback's own free plan allows 2 seats and 2 sites, and keeps feedback visible for 7 days.",
  },
  {
    question: "Is there an open-source or self-hosted Userback alternative?",
    answer:
      "FasterFixes is open source under AGPL-3.0 and runs on your own server, so client feedback never leaves your infrastructure. Userback is cloud only, and none of the other tools in this comparison publish their code or offer self-hosting.",
  },
  {
    question: "How much does Userback cost in 2027?",
    answer: `Userback has a free plan for 2 seats and 2 sites. ${userbackTeam.name} is ${formatPrice(userbackTeam)} a month for ${userbackTeam.seats} seats, or ${yearly(userbackTeam)} billed yearly. ${userbackBusiness.name} is ${formatPrice(userbackBusiness)} a month for ${userbackBusiness.seats} seats, or ${yearly(userbackBusiness)} billed yearly, and is the first plan with console logs, network requests and session replay. ${userbackBusinessPlus.name} is ${formatPrice(userbackBusinessPlus)} a month for ${userbackBusinessPlus.seats} seats, or ${yearly(userbackBusinessPlus)} billed yearly. Extra seats cost ${formatPrice(userbackExtraSeat)} a month, or ${formatPrice(userbackExtraSeatBilledYearly)} billed yearly. Prices were checked on Userback's pricing page in ${USERBACK_ALTERNATIVES_CHECKED_ON}.`,
  },
  {
    question: "Which Userback alternative works with Jira or Linear?",
    answer: `Userback's two-way Jira and ClickUp sync starts on ${userbackBusiness.name} at ${formatPrice(userbackBusiness)} a month. FasterFixes includes GitHub, Linear and Jira from $${proPrice} a month. Marker.io has the deepest two-way sync, with Jira from its ${formatPrice(markerIoTeam)} Team plan, and Feedbucket includes every integration on every plan.`,
  },
  {
    question: "Which Userback alternatives have an MCP server?",
    answer:
      "FasterFixes, Marker.io, BugHerd, Usersnap and Feedbucket all ship an MCP server on every plan, so Claude Code, Cursor and other coding agents can read feedback directly. Userback has one too, from its Team plan. FasterFixes is the only one you can self-host end to end.",
  },
  {
    question: "What is the difference between Userback and Usersnap?",
    answer: `Both collect feedback from the users of a live product, with surveys and feature requests next to bug reports. Userback sells seat bundles from ${formatPrice(userbackTeam)} a month for ${userbackTeam.seats} seats and has a free plan. Usersnap has no free plan, starts at ${formatPrice(usersnapStarter)} a month for ${usersnapStarter.seats} seats, and has unlimited seats from Growth at ${formatPrice(usersnapGrowth)}. Neither can be self-hosted.`,
  },
];
