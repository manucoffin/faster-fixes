import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES as PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type {
  AlternativePick,
  AlternativeTool,
} from "../../_types/alternative-tool";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const freeFeedbacks = PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;
const { userback, markerIo, bugherd, usersnap, gleap, ruttl, feedbucket } =
  PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const USERBACK_ALTERNATIVES_CHECKED_ON = "December 2026";

export const userbackTeam = userback.plans.team;
export const userbackBusiness = userback.plans.business;
export const userbackBusinessPlus = userback.plans.businessPlus;
export const userbackExtraSeat = userback.otherPrices.extraSeat;
export const userbackExtraSeatBilledYearly =
  userback.otherPrices.extraSeatBilledYearly;

export const userbackAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for developer teams",
    bestFor:
      "Agencies and product teams who ship client feedback through GitHub, Linear, Jira or an AI coding agent.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "Developer context on every plan, flat pricing and self-hosting",
    summary: `An in-page widget your clients use on the live site, with no account and no extension. Each report carries a screenshot, the CSS selector, the React component tree, console logs, network requests and the minute of session replay before it, on every plan. The hosted Pro plan is $${proPrice} a month for up to ${proSeats} members, Agency is $${agencyPrice} for unlimited members, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "Free forever, hosted or self-hosted",
      `Console logs, network requests and replay from $0, where Userback starts them at ${formatPrice(userbackBusiness)}/mo`,
      "MCP server: Claude Code and Cursor read and fix feedback directly",
      "Flat price per workspace, not seat bundles",
    ],
    cons: [
      "No NPS or CSAT surveys, and no public feature request portal",
      `The hosted free plan stops at ${freeFeedbacks} feedback items`,
      "Self-hosting puts backups and upgrades on your team",
    ],
    competitorStillWins:
      "you run NPS or CSAT surveys, or a public feature request portal with voting.",
    verdict:
      "The pick when feedback has to end up as a developer task, at the lowest price on this list.",
    vsLink: {
      href: "/vs/userback",
      label: "FasterFixes vs Userback, in detail",
    },
    highlight: true,
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira-heavy teams",
    bestFor:
      "QA and product teams who need deep two-way sync with Jira and other trackers.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Native two-way tracker sync and unlimited reporters",
    summary: `A widget and browser extension that turns client reports into tracker issues with technical metadata. Starter is ${formatPrice(markerIo.plans.starter)} a month (${formatPrice({ amount: markerIo.plans.starter.billedYearlyAmount, currency: "USD" })} billed yearly) for ${markerIo.plans.starter.seats} seats; Jira needs the ${formatPrice(markerIo.plans.team)} Team plan.`,
    pros: [
      "Mature two-way sync with Jira, Linear, GitHub, Asana and more",
      "Unlimited reporters on every plan",
      "MCP server on all plans",
    ],
    cons: [
      "No free plan",
      `Jira only from the ${formatPrice(markerIo.plans.team)}/mo Team plan`,
      `Extra seats at ${formatPrice(markerIo.otherPrices.extraSeat)}/mo each`,
    ],
    competitorStillWins:
      "you want a free plan, or surveys and feature requests next to bug reports.",
    verdict: "The most complete tracker integration, at a premium.",
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "usersnap",
    name: "Usersnap",
    tag: "Closest to Userback",
    bestFor:
      "Product teams who run bug reports, surveys and feature boards across several projects.",
    startingPrice: `${formatPublishedPrice(usersnap.plans.starter, "/mo")}, ${usersnap.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "Free trial",
    selfHosted: false,
    edge: "Unlimited seats from the Growth plan",
    summary: `Bug reports, NPS surveys and feature boards in one platform, like Userback. Starter is ${formatPrice(usersnap.plans.starter)} a month for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects; from Growth at ${formatPrice(usersnap.plans.growth)} a month, seats are unlimited and plans are sized by projects.`,
    pros: [
      "Unlimited seats from the Growth plan",
      "Surveys, feature boards and bug reports together",
      "A free month of Premium once you collect 20 feedback items",
    ],
    cons: [
      "No free plan",
      `Starter is capped at ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects`,
      "Priced in euros",
    ],
    competitorStillWins:
      "you want a permanent free plan, or a lower price for a team of five.",
    verdict:
      "The closest match to Userback's scope, priced by project instead of by seat.",
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for agencies on a Kanban board",
    bestFor:
      "Agencies who want client feedback on a built-in task board rather than in a tracker.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    edge: "Built-in Kanban board and unlimited guests",
    summary: `Clients pin comments on the live site and each one lands as a card on BugHerd's own board. Standard is ${formatPrice(bugherd.plans.standard)} a month for ${bugherd.plans.standard.seats} members, and guests are unlimited on every plan.`,
    pros: [
      "Unlimited guests and projects on every plan",
      "Simple for non-technical clients",
      "Built-in task board",
    ],
    cons: [
      "No free plan, 7-day trial",
      `Jira, Linear, Asana and ClickUp only from the ${formatPrice(bugherd.plans.premium)}/mo Premium plan`,
      "No surveys or in-app feedback for end users",
    ],
    competitorStillWins:
      "you collect feedback from the users of a product, not only from clients.",
    verdict:
      "A solid client-feedback board, but tracker sync sits on the top tier.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best for in-app support",
    bestFor:
      "SaaS teams who want live chat, a help center and bug reports in one widget.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    edge: "An AI support agent and live chat next to bug reports",
    summary: `Gleap now sells AI customer support: live chat, a help center and an AI agent, with bug reporting alongside. Hobby is ${formatPrice(gleap.plans.hobby)} a month for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project, without integrations; Growth is ${formatPrice(gleap.plans.growth)} for ${gleap.plans.growth.seats} seats, plus ${formatPrice(gleap.otherPrices.extraSeat)} for each extra seat.`,
    pros: [
      "An AI agent answers routine questions before a human does",
      "Chat, help center and bug reports in one widget",
      `Unlimited seats on the ${formatPrice(gleap.plans.pro)}/mo Pro plan`,
    ],
    cons: [
      "No free plan, 7-day trial",
      "No integrations on Hobby",
      `AI conversations billed on top, at ${formatPrice(gleap.otherPrices.aiConversation)} each`,
    ],
    competitorStillWins:
      "you want a feedback tool with a free plan rather than a support desk.",
    verdict: "A support desk that captures bugs, more than a feedback tool.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  {
    id: "ruttl",
    name: "Ruttl",
    tag: "Best budget pick",
    bestFor: "Small teams on a budget who review websites and PDFs.",
    startingPrice: `Free, then ${formatPrice(ruttl.plans.pro)}/user/mo`,
    freePlan: { type: "yes", note: "1 project, 5 pages" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "Low per-user price, with PDF review",
    summary: `Website and PDF commenting, with live CSS edits on the page. Pro is ${formatPrice(ruttl.plans.pro)} per user a month with unlimited projects.`,
    pros: [
      "Cheapest paid entry point here",
      "PDF review included",
      "Trello, Slack, Asana and Jira on the free plan",
    ],
    cons: [
      "Per-user pricing grows with the team",
      "The free plan is tight: 1 project, 5 pages",
      "No console logs, network requests or session replay",
    ],
    competitorStillWins:
      "you need session replay, console logs or surveys alongside the comments.",
    verdict:
      "Good value for design reviews, light once the bug is in the code.",
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  {
    id: "feedbucket",
    name: "Feedbucket",
    tag: "Best integration breadth",
    bestFor:
      "Agencies who want client feedback in whichever tool each project uses.",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "Every integration on every plan",
    summary: `A website widget with unlimited projects and client reporters. Pro is ${formatPrice(feedbucket.plans.pro)} a month for ${feedbucket.plans.pro.seats} members, and every integration, from Jira and Linear to Basecamp, is on every plan.`,
    pros: [
      "All integrations on every plan",
      "Unlimited projects and client reporters",
      "14-day trial without a card",
    ],
    cons: [
      "No free plan",
      `Only ${feedbucket.plans.pro.seats} members on Pro`,
      "No surveys or feature requests",
    ],
    competitorStillWins:
      "you collect feedback from the users of a product with surveys and a feature portal.",
    verdict: "Wide integration coverage at a mid-range price.",
  },
];

export const userbackAlternativePicks: AlternativePick[] = [
  {
    need: "Feedback should become a developer task",
    toolId: "fasterfixes",
    reason: "Developer context, tracker sync and an MCP server from $0.",
  },
  {
    need: "You want to self-host",
    toolId: "fasterfixes",
    reason: "The only tool here you can run on your own server.",
  },
  {
    need: "Your team lives in Jira",
    toolId: "marker-io",
    reason: "The deepest two-way Jira sync on this list.",
  },
  {
    need: "You want Userback's scope without seat bundles",
    toolId: "usersnap",
    reason: "Surveys, feature boards and unlimited seats from Growth.",
  },
  {
    need: "Your clients need a board they understand",
    toolId: "bugherd",
    reason: "A Kanban board built around website feedback.",
  },
  {
    need: "You also run customer support in the widget",
    toolId: "gleap",
    reason: "Live chat, a help center and an AI agent next to bug reports.",
  },
];
