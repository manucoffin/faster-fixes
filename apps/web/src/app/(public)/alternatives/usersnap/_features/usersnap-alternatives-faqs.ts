import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPrice } from "@/app/(public)/_helpers/format-competitor-price";
import type { VsFaqItem } from "../../../vs/_features/vs-faq-section";
import { usersnapStarter } from "../_helpers/usersnap-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const {
  bugherd,
  markerIo,
  userback,
  gleap,
  feedbucket,
  ruttl,
  atarim,
  markupIo,
} = COMPETITOR_PRICES;

// The /vs/usersnap FAQ answers the head-to-head questions: the two FAQs share
// no question.
export const usersnapAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Usersnap alternative?",
    answer: `It depends on what you miss in Usersnap. For a developer-ready report at a flat price, FasterFixes: $${proPrice} a month for ${proSeats} members, or $0 self-hosted. For a team that lives in Jira, Marker.io. For clients who want a board to follow, BugHerd. To keep surveys and a feature portal, Userback, which also has a free plan.`,
  },
  {
    question: "Is there a free Usersnap alternative?",
    answer: `Yes, several. FasterFixes has a hosted Free plan (${free.projects} project, ${free.feedbacks} feedback items, ${free.seats} member) with no time limit and no card, and is free to self-host at any team size. Userback's free plan covers 2 seats and 2 projects but hides feedback after 7 days. Ruttl's covers 1 project and 5 pages, Atarim's 1 project and 200 AI credits, once.`,
  },
  {
    question: "Which Usersnap alternative can you self-host?",
    answer:
      "Only FasterFixes on this list. The dashboard, API and MCP server are licensed under AGPL-3.0 and the widget packages under MIT: you deploy the whole stack on your own infrastructure, with your own database and storage. Usersnap is cloud only, and so is every other tool compared here.",
  },
  {
    question: "How much do Usersnap alternatives cost?",
    answer: `Entry plans run from $0 to ${formatPrice(markupIo.plans.pro)} a month, against ${formatPrice(usersnapStarter)} for Usersnap ${usersnapStarter.name}. FasterFixes is $${proPrice} flat for ${proSeats} members and $${agencyPrice} for unlimited members. Ruttl is ${formatPrice(ruttl.plans.pro)} per user, Gleap ${formatPrice(gleap.plans.hobby)} for a single seat, Userback ${formatPrice(userback.plans.team)} for ${userback.plans.team.seats} seats, Feedbucket ${formatPrice(feedbucket.plans.pro)} for ${feedbucket.plans.pro.seats}, BugHerd ${formatPrice(bugherd.plans.standard)} for ${bugherd.plans.standard.seats}, Marker.io ${formatPrice(markerIo.plans.starter)} for ${markerIo.plans.starter.seats} and Atarim ${formatPrice(atarim.plans.pro)} for up to ${atarim.plans.pro.seats}.`,
  },
  {
    question: "Which Usersnap alternative syncs with Jira, Linear and GitHub?",
    answer: `FasterFixes syncs GitHub, Linear, Jira and Trello both ways from Pro, at $${proPrice} a month. Marker.io also syncs all three both ways, with Jira from Team at ${formatPrice(markerIo.plans.team)}. Feedbucket includes every integration on its first plan. Gleap connects them from Team, at ${formatPrice(gleap.plans.team)}, and BugHerd keeps Jira and Linear for ${bugherd.plans.premium.name}, at ${formatPrice(bugherd.plans.premium)}.`,
  },
  {
    question: "Do Usersnap alternatives include session replay?",
    answer: `Five of them do. FasterFixes attaches a Recording of the last minute to every report, on every plan. Marker.io includes replay on Team at ${formatPrice(markerIo.plans.team)} a month, BugHerd on ${bugherd.plans.premium.name} at ${formatPrice(bugherd.plans.premium)}, Userback on Business at ${formatPrice(userback.plans.business)} and Gleap on Team at ${formatPrice(gleap.plans.team)}. Usersnap records the screen when the reporter starts it, which misses what happened before.`,
  },
];
