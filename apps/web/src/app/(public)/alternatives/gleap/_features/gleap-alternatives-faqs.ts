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
import { gleapHobby, gleapTeam } from "../_helpers/gleap-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const { gleap, markerIo, bugherd, userback, jam, intercom } = COMPETITOR_PRICES;
const usd = (amount: number) => formatAmount(amount, "USD");

// The /vs/gleap FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const gleapAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Gleap alternative?",
    answer: `It depends on what you use Gleap for. To collect client feedback on websites and hand it to a coding agent, FasterFixes: $${proPrice} a month for ${proSeats} members, or $0 self-hosted. For a team that lives in Jira or Linear, Marker.io. For bugs from a native mobile app, Luciq. If live chat and a help center are the main job, Intercom, or stay on Gleap.`,
  },
  {
    question: "Is there a free Gleap alternative?",
    answer: `Yes. FasterFixes has a hosted Free plan (${free.projects} project, ${free.feedbacks} feedback items, ${free.seats} member) with no time limit and no card, and is free to self-host at any team size. Userback's free plan covers 2 seats and 2 sites but shows feedback for 7 days only, and Jam's covers 30 recordings a month. Gleap itself has no free plan, only a 7-day trial.`,
  },
  {
    question: "Can you self-host a Gleap alternative?",
    answer:
      "Only FasterFixes on this list. The dashboard, API and MCP server are licensed under AGPL-3.0 and the widget packages under MIT: you deploy the whole stack on your own infrastructure, with your own database and storage. Gleap lets you pick EU or US hosting, but it is cloud only, like every other tool compared here.",
  },
  {
    question: "How much does Gleap cost?",
    answer: `Billed yearly, ${gleapHobby.name} is ${usd(gleapHobby.billedYearlyAmount)} a month for ${gleapHobby.seats} seat and ${gleapHobby.projects} project, ${gleapTeam.name} is ${usd(gleapTeam.billedYearlyAmount)} with unlimited seats, ${gleap.plans.pro.name} ${usd(gleap.plans.pro.billedYearlyAmount)} and ${gleap.plans.enterprise.name} from ${usd(gleap.plans.enterprise.billedYearlyAmount)}. Monthly billing costs about 20% more. AI conversations are billed on top from a prepaid balance, at about ${formatPrice(gleap.otherPrices.aiConversation)} each.`,
  },
  {
    question: "Which Gleap alternative has live chat?",
    answer: `Intercom, the support desk on this list: Messenger live chat, a shared inbox and a help center, from ${formatPrice(intercom.otherPrices.essentialNewCustomer)} per seat a month for new customers, with Fin at ${formatPrice(intercom.otherPrices.finPerOutcome)} per outcome. The feedback tools here have no native live chat. Userback connects to Intercom and Zendesk instead.`,
  },
  {
    question: "Which Gleap alternatives include session replay and MCP?",
    answer: `FasterFixes attaches a Recording of the last minute to every report and ships an MCP server, on every plan. Marker.io has MCP on every plan and replay on Team at ${formatPrice(markerIo.plans.team)} a month. Userback has MCP from Team and replay on Business at ${formatPrice(userback.plans.business)}. BugHerd keeps replay for ${bugherd.plans.premium.name}, at ${formatPrice(bugherd.plans.premium)}. Jam, a recorder rather than a widget, includes MCP on its free plan, then costs ${formatPrice(jam.plans.team)} per creator on Team.`,
  },
];
