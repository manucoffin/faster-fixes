import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES as PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPrice } from "@/app/(public)/_helpers/format-competitor-price";
import type {
  AlternativePick,
  AlternativeTool,
} from "../../_types/alternative-tool";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const freeFeedbacks = PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;
const { markupIo, markerIo, bugherd, pastel, ruttl, userback, feedbucket } =
  PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const MARKUP_IO_ALTERNATIVES_CHECKED_ON = "December 2026";

export const markupIoPro = formatPrice(markupIo.plans.pro);
export const markupIoBusiness = formatPrice(markupIo.plans.business);
export const markupIoExtraMarkUp = formatPrice(
  markupIo.otherPrices.extraMarkUp,
);

export const markupIoAlternatives: AlternativeTool[] = [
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
    edge: "Open source, self-hostable, and an MCP server for coding agents",
    summary: `An in-page widget your clients use on the live site, with no extension to install. Each report carries a screenshot, the CSS selector, the React component tree, console logs, network requests and the minute of session replay before it. Reviewers can also talk through a problem in a narrated recording, transcribed for your team and your coding agent. The hosted Pro plan is $${proPrice} a month for up to ${proSeats} members, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "Free forever, hosted or self-hosted",
      `GitHub, Linear, Jira, Trello and Slack from $${proPrice}/mo`,
      "MCP server: Claude Code and Cursor read and fix feedback directly",
      "Developer context on every report, not just a pin on a screenshot",
    ],
    cons: [
      "Built for websites: no PDF or image proofing",
      `The hosted free plan stops at ${freeFeedbacks} feedback items`,
      "Younger product, smaller ecosystem",
    ],
    competitorStillWins:
      "most of what you review is PDFs, images or design files rather than live web pages.",
    verdict:
      "The pick when feedback has to end up as a developer task, at the lowest price on this list.",
    vsLink: {
      href: "/vs/markup-io",
      label: "FasterFixes vs Markup.io, in detail",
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
    edge: "Native two-way tracker sync and an MCP server",
    summary: `A widget and browser extension that turns client reports into tracker issues with technical metadata. Starter is ${formatPrice(markerIo.plans.starter)} a month (${formatPrice({ amount: markerIo.plans.starter.billedYearlyAmount, currency: "USD" })} billed yearly) for ${markerIo.plans.starter.seats} seats; Jira needs the ${formatPrice(markerIo.plans.team)} Team plan.`,
    pros: [
      "Mature two-way sync with Jira, Linear, GitHub, Asana and more",
      "Unlimited reporters on every plan",
      "MCP server on all plans",
    ],
    cons: [
      "No free plan",
      `Jira only from the ${formatPrice(markerIo.plans.team)}/mo Team plan`,
      "Seat-based pricing adds up as the team grows",
    ],
    competitorStillWins:
      "you need unlimited internal users at one price, or you review files as much as websites.",
    verdict: "The most complete tracker integration, at a premium.",
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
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
      "No review of uploaded video files",
    ],
    competitorStillWins:
      "you review uploaded videos, or need more than 25 internal users.",
    verdict:
      "A solid client-feedback board, but tracker sync sits on the top tier.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "pastel",
    name: "Pastel",
    tag: "Closest to Markup.io",
    bestFor:
      "Designers and agencies who want Markup.io-style commenting on sites and assets.",
    startingPrice: `Free, then ${formatPrice(pastel.plans.pro)}/mo Pro`,
    freePlan: { type: "yes", note: "1 user, 1 canvas" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "A free plan and a similar review workflow",
    summary: `Share a link, and reviewers comment on websites, screenshots and other assets without an account. Pro is ${formatPrice(pastel.plans.pro)} a month (${formatPrice({ amount: pastel.plans.pro.billedYearlyAmount, currency: "USD" })} billed yearly) for ${pastel.plans.pro.seats} users and 3 canvases.`,
    pros: [
      "Free plan",
      "Guests comment without an account",
      "Closest workflow to Markup.io",
    ],
    cons: [
      `Tracker integrations only from the ${formatPrice(pastel.plans.team)}/mo Team plan`,
      "Pro is capped at 3 canvases",
      "Light on developer context",
    ],
    competitorStillWins:
      "you want unlimited internal users and native PDF review on one plan.",
    verdict: "The easiest switch for teams who like how Markup.io works.",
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
      "No GitHub or Linear integration named",
    ],
    competitorStillWins:
      "a large team would pay more per user than Markup.io's flat price.",
    verdict: "Good value for small teams who need sites and PDFs.",
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Best for SaaS products",
    bestFor:
      "SaaS teams who collect user feedback inside their product as well as client reviews.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "In-app feedback, surveys and session replay",
    summary: `A feedback widget for live products: bug reports, feature requests, surveys and session replay. Team is ${formatPrice(userback.plans.team)} a month for ${userback.plans.team.seats} seats; Jira and ClickUp two-way sync starts on the ${formatPrice(userback.plans.business)} Business plan.`,
    pros: [
      "Free plan",
      "Beyond bugs: surveys and feature requests",
      "MCP server from the Team plan",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Two-way Jira sync from ${formatPrice(userback.plans.business)}/mo`,
      "More product-feedback tool than review tool",
    ],
    competitorStillWins:
      "you review static assets like PDFs and images with clients.",
    verdict:
      "The right call when feedback comes from users, not only from clients.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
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
      "Websites only",
    ],
    competitorStillWins: "you need file and PDF review.",
    verdict: "Wide integration coverage at a mid-range price.",
  },
];

export const markupIoAlternativePicks: AlternativePick[] = [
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
    need: "You want the closest workflow to Markup.io",
    toolId: "pastel",
    reason: "Link-based reviews with guest comments and a free plan.",
  },
  {
    need: "You review PDFs on a small budget",
    toolId: "ruttl",
    reason: "Websites and PDFs from a free plan.",
  },
  {
    need: "You collect feedback inside a SaaS product",
    toolId: "userback",
    reason: "Surveys, feature requests and replay in one widget.",
  },
];
