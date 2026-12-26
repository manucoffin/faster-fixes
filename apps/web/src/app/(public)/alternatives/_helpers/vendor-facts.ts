import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatBilledYearly,
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { AlternativeTool } from "../_types/alternative-tool";

const { atarim, bugherd, feedbucket, gleap, jam, markerIo } = COMPETITOR_PRICES;
const { markupIo, ruttl, userback, usersnap } = COMPETITOR_PRICES;

type VendorFacts = Pick<
  AlternativeTool,
  | "id"
  | "name"
  | "startingPrice"
  | "freePlan"
  | "trial"
  | "selfHosted"
  | "vsLink"
  | "highlight"
>;

// What an "alternatives" page states about a tool whatever the competitor.
export const VENDOR_FACTS = {
  fasterfixes: {
    id: "fasterfixes",
    name: "FasterFixes",
    startingPrice: `$0 self-hosted, $${PLAN_PRICES[SubscriptionPlanName.Pro]}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    highlight: true,
  },
  atarim: {
    id: "atarim",
    name: "Atarim",
    startingPrice: `Free, then ${formatPrice(atarim.plans.pro)}/mo Pro`,
    freePlan: { type: "yes", note: "1 project, 200 AI credits" },
    trial: "Free plan instead",
    selfHosted: false,
    vsLink: { href: "/vs/atarim", label: "FasterFixes vs Atarim" },
  },
  bugherd: {
    id: "bugherd",
    name: "BugHerd",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  feedbucket: {
    id: "feedbucket",
    name: "Feedbucket",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
  },
  gleap: {
    id: "gleap",
    name: "Gleap",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, card required",
    selfHosted: false,
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  jam: {
    id: "jam",
    name: "Jam",
    startingPrice: `Free, then ${formatPrice(jam.plans.team)}/creator/mo`,
    freePlan: { type: "yes", note: "30 Jams a month" },
    trial: "14 days on Team",
    selfHosted: false,
  },
  markerIo: {
    id: "marker-io",
    name: "Marker.io",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  markupIo: {
    id: "markup-io",
    name: "Markup.io",
    startingPrice: `${formatPrice(markupIo.plans.pro)}/mo flat`,
    freePlan: { type: "no" },
    trial: "14 days",
    selfHosted: false,
    vsLink: { href: "/vs/markup-io", label: "FasterFixes vs Markup.io" },
  },
  ruttl: {
    id: "ruttl",
    name: "Ruttl",
    startingPrice: `Free, then ${formatPrice(ruttl.plans.pro)}/user/mo`,
    freePlan: { type: "yes", note: "1 project, 5 pages" },
    trial: "Free plan instead",
    selfHosted: false,
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  userback: {
    id: "userback",
    name: "Userback",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  usersnap: {
    id: "usersnap",
    name: "Usersnap",
    startingPrice: `${formatPublishedPrice(usersnap.plans.starter, "/mo")}, ${usersnap.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "Free trial",
    selfHosted: false,
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
} satisfies Record<string, VendorFacts>;

// Reviewed in the same words on the BugHerd and Atarim pages.
export const MARKUP_IO_REVIEW: Omit<AlternativeTool, "competitorStillWins"> = {
  ...VENDOR_FACTS.markupIo,
  tag: "Best for mixed formats",
  bestFor:
    "Creative and marketing agencies who review websites, PDFs, videos and design files in one place.",
  edge: "A flat price for unlimited users, 30+ file types",
  summary: `A flat-rate feedback tool that annotates websites, PDFs, images, videos and HTML emails: 30+ file types in one workspace. Pro starts at ${formatPrice(markupIo.plans.pro)} a month for 50 MarkUps and unlimited users. Business starts at ${formatPrice(markupIo.plans.business)} and adds branding and a vanity domain. The free plan was discontinued in January 2025.`,
  pros: [
    `Unlimited users for ${formatPrice(markupIo.plans.pro)}/mo flat`,
    "30+ file types in one workspace",
    "No script to install: websites load through a URL proxy",
  ],
  cons: [
    "No free plan since January 2025",
    "No console logs, DOM selectors or component tree",
    "MarkUps are capped each month",
    "No self-hosted option",
  ],
  verdict: "The pick for agencies who review far more than websites.",
};

export const USERSNAP_REVIEW: AlternativeTool = {
  ...VENDOR_FACTS.usersnap,
  tag: "Best for enterprise product teams",
  bestFor:
    "Enterprise product teams who run in-app surveys, user acceptance testing and stakeholder reviews.",
  edge: "In-product surveys and unlimited seats from Growth",
  summary: `An enterprise feedback platform used by Red Hat, LEGO and Harvard, strong on in-product surveys and stakeholder feedback loops. Starter is ${formatPrice(usersnap.plans.starter)} a month (${formatBilledYearly(usersnap.plans.starter)} billed yearly) for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. Growth, at ${formatPrice(usersnap.plans.growth)} a month (${formatBilledYearly(usersnap.plans.growth)} billed yearly), has unlimited seats and ${usersnap.plans.growth.projects} projects.`,
  pros: [
    "Targeted in-product surveys and logic-based forms",
    "Stakeholder portals for user acceptance testing and release sign-off",
    "Jira, Linear, Azure DevOps, GitHub and Slack integrations",
    "AI feedback analysis and an MCP server",
  ],
  cons: [
    `Starter covers ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects only`,
    "No free plan, a free trial only",
    "Built for product teams, not client website reviews",
    "Priced in euros, with no self-hosted option",
  ],
  competitorStillWins:
    "you run client website reviews rather than product research.",
  verdict: "Built for product research at scale, more than client reviews.",
};
