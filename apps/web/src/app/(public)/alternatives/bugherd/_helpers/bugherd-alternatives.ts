import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES as PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatBilledYearly,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import {
  MARKUP_IO_REVIEW,
  USERSNAP_REVIEW,
  VENDOR_FACTS,
} from "../../_helpers/vendor-facts";
import type {
  AlternativePick,
  AlternativeTool,
} from "../../_types/alternative-tool";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;
const freeFeedbacks = PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;
const { bugherd, markerIo, userback, atarim, gleap, ruttl } = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const BUGHERD_ALTERNATIVES_CHECKED_ON = "December 2026";

export const bugherdStandard = bugherd.plans.standard;
export const bugherdStudio = bugherd.plans.studio;
export const bugherdPremium = bugherd.plans.premium;
export const bugherdExtraSeat = bugherd.otherPrices.extraSeat;

export const bugherdAlternatives: AlternativeTool[] = [
  {
    ...VENDOR_FACTS.fasterfixes,
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and solo developers who want feedback to reach Claude Code, Cursor or Windsurf without copying context by hand.",
    edge: "Developer context on every plan, and self-hosting from $0",
    summary: `An open-source website feedback widget built for developers. Clients comment on the live site from the widget, with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, the browser environment, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members, Agency is $${agencyPrice} for unlimited members, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "MCP server: your AI agent fetches new feedback, locates the component, applies the fix and marks it resolved",
      "The deepest auto-context in this category, on every plan",
      `Flat pricing: $${proPrice}/mo for a ${proSeats}-person team, where BugHerd Standard is ${formatPrice(bugherdStandard)}/mo`,
      "GitHub, Linear, Jira and Trello on Pro, with no Zapier in between",
      "Self-hosted under AGPL-3.0, widget packages under MIT: no vendor lock-in",
    ],
    cons: [
      "Newer product: a smaller community and fewer integrations than BugHerd or Marker.io",
      "No session analytics: each report carries the minute before it, not the whole visit",
      `The hosted free plan stops at ${freeFeedbacks} feedback items, tight for a real client review cycle`,
      "No mobile SDK: the widget is web only",
    ],
    competitorStillWins:
      "your clients need a task board of their own, or reviewers must comment through a Chrome extension on sites you cannot add a script to.",
    verdict:
      "The pick when client feedback has to reach your code and your AI agent, at the lowest flat price on this list.",
    vsLink: {
      href: "/vs/bugherd",
      label: "FasterFixes vs BugHerd, in detail",
    },
  },
  {
    ...VENDOR_FACTS.markerIo,
    tag: "Best for Jira and Linear teams",
    bestFor:
      "Agencies managing 3 to 50 client websites who need structured bug reports in their existing issue tracker.",
    edge: "Linear sync from the first plan, and network requests on Team",
    summary: `The most polished bug reporting tool for teams already in Jira, Linear or GitHub. Reporters submit through the widget for free, and seats are for your internal team. Starter is ${formatPrice(markerIo.plans.starter)} a month (${formatBilledYearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats and up to 10 projects. Team, at ${formatPrice(markerIo.plans.team)} a month (${formatBilledYearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
    pros: [
      "Unlimited reporters, with no account required",
      "Two-way sync with Jira, Linear, GitHub, GitLab, Asana, ClickUp and more",
      "Session replay, console logs and network requests on Team",
      "AI translation, rewrite and title generation on every paid plan",
      "MCP server on all plans",
    ],
    cons: [
      `No free plan: ${formatPrice(markerIo.plans.starter)}/mo is the floor`,
      "Starter caps pageviews at 5,000 a month",
      "Guests with dashboard access take a paid seat",
      "No self-hosted option",
    ],
    competitorStillWins:
      "your clients want a task board inside the feedback tool rather than a link to your tracker.",
    verdict: "The best two-way tracker sync in this category, at a premium.",
  },
  {
    ...VENDOR_FACTS.userback,
    tag: "Best for SaaS product teams",
    bestFor:
      "SaaS product teams who close the full loop, from bug report to NPS survey to feature request portal, without stitching tools together.",
    edge: "A free plan, NPS surveys and a feature portal",
    summary: `A feedback platform for SaaS product teams: visual feedback, session replay, NPS surveys and a feature portal in one place. Team is ${formatPrice(userback.plans.team)} a month (${formatBilledYearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${formatBilledYearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs and network requests.`,
    pros: [
      "A free plan for 2 seats and 2 projects",
      "Feature portal and NPS or CSAT surveys built in",
      "Session replay on Business",
      "MCP server for AI agent workflows",
      "SOC 2 Type II certified",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Developer context starts on Business, at ${formatBilledYearly(userback.plans.business)}/mo billed yearly`,
      "Some screenshot features need a browser extension on lower tiers",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you review client websites and want a simple board, not a product feedback suite.",
    verdict:
      "The right call when feedback comes from the users of a product, not only from clients.",
  },
  {
    ...VENDOR_FACTS.atarim,
    tag: "Best for WordPress agencies",
    bestFor:
      "WordPress agencies and creative teams who want AI design reviews, SEO audits and accessibility checks in the feedback workflow.",
    edge: "AI reviews and one flat plan up to 100 seats",
    summary: `A visual collaboration platform with an AI InnerCircle of six specialist agents. Built for WordPress agencies, it now works on any URL. Pro is ${formatPrice(atarim.plans.pro)} a month, or ${formatBilledYearly(atarim.plans.pro)} billed yearly, for up to ${atarim.plans.pro.projects.toLocaleString("en-US")} projects and ${atarim.plans.pro.seats} seats, with 5,000 AI credits a month. Extra credits cost ${formatPrice(atarim.otherPrices.aiCreditsPerThousand)} per 1,000.`,
    pros: [
      "Six AI specialists review design, SEO and UX",
      "A free MCP server for Claude, Codex and other clients",
      "Unlimited guests on every plan",
      "One flat plan: team growth does not change the bill",
      "Time tracking and a Kanban board built in",
    ],
    cons: [
      `A high entry price for feedback alone: ${formatPrice(atarim.plans.pro)}/mo`,
      "The AI layer is overkill for teams that want plain visual comments",
      "Setup is smoother on WordPress than on other stacks",
      "The free plan is 1 project and 200 AI credits, once",
    ],
    competitorStillWins:
      "you want plain visual comments without AI credits to budget for.",
    verdict:
      "Strong for WordPress agencies who want AI reviews, heavy for anyone else.",
  },
  {
    ...VENDOR_FACTS.gleap,
    tag: "Best all-in-one for SaaS",
    bestFor:
      "SaaS teams who want live chat, bug reporting, session replay, NPS surveys and a public roadmap on one bill.",
    edge: "Live chat, an AI chatbot and mobile SDKs",
    summary: `Customer support and feedback in one widget: bug reports, live chat, the Kai AI chatbot, surveys and a roadmap. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${formatBilledYearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project. Team is ${formatPrice(gleap.plans.team)} (${formatBilledYearly(gleap.plans.team)} billed yearly) for unlimited seats and adds session replay and every integration, and Pro is ${formatPrice(gleap.plans.pro)} (${formatBilledYearly(gleap.plans.pro)} billed yearly). AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      `Unlimited seats from Team, at ${formatBilledYearly(gleap.plans.team)}/mo billed yearly`,
      "Kai answers user questions from your knowledge base, around the clock",
      "Session replay on bug reports, from Team",
      "iOS, Android, Flutter and React Native SDKs",
      "A public roadmap with feature voting",
    ],
    cons: [
      `No free plan: Hobby is ${formatBilledYearly(gleap.plans.hobby)}/mo billed yearly, for 1 seat`,
      "More than you need for website feedback",
      "AI conversations are a variable cost to budget for",
      `No integrations on Hobby: Jira, Linear and GitHub start on Team, at ${formatBilledYearly(gleap.plans.team)}/mo billed yearly`,
    ],
    competitorStillWins:
      "you only need clients to annotate a staging site, without a support desk around it.",
    verdict:
      "A support desk that also captures bugs, more than a feedback tool.",
  },
  {
    ...VENDOR_FACTS.ruttl,
    tag: "Best for live CSS edits",
    bestFor:
      "Small design teams and freelancers who leave exact CSS values for developers, not vague annotations.",
    edge: "A free plan and live CSS edits on the page",
    summary: `A lightweight visual feedback tool with live CSS editing: reviewers change font sizes, colors and spacing on the page and share the exact values. Basic is free for up to 5 users, 1 project and 5 pages. Pro is ${formatPrice(ruttl.plans.pro)} per user a month, with unlimited projects and pages.`,
    pros: [
      "Live CSS editing, unique in this category",
      "A free plan for a single client engagement",
      "No account needed for clients: share a link",
      "Desktop, tablet and mobile previews with comments in place",
    ],
    cons: [
      "User reviews report bugs on password-protected staging sites",
      `Per-user pricing: ${formatAmount(ruttl.plans.pro.amount * 5, "USD")}/mo for a team of five`,
      "Jira, Slack and ClickUp tasks link back to Ruttl rather than sync the feedback",
      "5 pages per project on the free plan",
    ],
    competitorStillWins: `your team has more than two or three people: at ${formatPrice(ruttl.plans.pro)} per user, Ruttl passes BugHerd's bundled seats quickly.`,
    verdict:
      "Good value for small design reviews, light once the bug is in the code.",
  },
  {
    ...MARKUP_IO_REVIEW,
    competitorStillWins:
      "you only review websites and want each comment to land as a task on a board.",
  },
  USERSNAP_REVIEW,
];

export const bugherdAlternativePicks: AlternativePick[] = [
  {
    need: "You run a small dev agency",
    toolId: "fasterfixes",
    reason: `Pro is $${proPrice}/mo flat for ${proSeats} members, against ${formatPrice(bugherdStandard)}/mo for BugHerd Standard.`,
  },
  {
    need: "You want to own your data",
    toolId: "fasterfixes",
    reason:
      "Self-host the dashboard, API and MCP server under AGPL-3.0, with your own database.",
  },
  {
    need: "Reports must reach Jira or Linear",
    toolId: "marker-io",
    reason: "The best two-way sync, and clients report with no account at all.",
  },
  {
    need: "Chat, bug reports and a roadmap on one bill",
    toolId: "gleap",
    reason: `Team covers unlimited seats for ${formatBilledYearly(gleap.plans.team)}/mo billed yearly.`,
  },
  {
    need: "You build on WordPress and want AI reviews",
    toolId: "atarim",
    reason: "Six AI specialists review design, SEO and UX on every project.",
  },
  {
    need: "You review PDFs and videos, not only websites",
    toolId: "markup-io",
    reason: "30+ file types in one workspace, for a flat price.",
  },
];
