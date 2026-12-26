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
const {
  atarim,
  bugherd,
  markerIo,
  feedbucket,
  ruttl,
  userback,
  usersnap,
  gleap,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const ATARIM_ALTERNATIVES_CHECKED_ON = "December 2026";

export const atarimPro = atarim.plans.pro;
export const atarimAiCredits = atarim.otherPrices.aiCreditsPerThousand;

export const atarimAlternatives: AlternativeTool[] = [
  {
    ...VENDOR_FACTS.fasterfixes,
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and solo developers who fix client sites themselves and want feedback to reach Claude Code, Cursor or Codex with the code context attached.",
    edge: "Developer context, an MCP server for the fix, self-hosting from $0",
    summary: `An open-source website feedback widget built for developers. Clients comment on the live site from the widget, with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, the browser environment, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members, Agency is $${agencyPrice} for unlimited members, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "MCP server: your AI agent reads a Feedback, finds the component, proposes the fix and sets the Status",
      "Console logs, network requests, DOM selector and session replay on every plan, where Atarim captures a screenshot, the URL and browser data",
      "No AI credits to budget for: the plan price is the bill",
      "GitHub, Linear, Jira and Trello synced both ways on Pro",
      "Self-hosted under AGPL-3.0, widget packages under MIT: no vendor lock-in",
    ],
    cons: [
      "No WordPress plugin and no Chrome extension: installation is one script tag",
      "No client portal, and a white label for the widget only",
      `The hosted free plan stops at ${freeFeedbacks} feedback items, tight for a real client review cycle`,
      "Fewer integrations than Atarim: no Asana, ClickUp, Monday.com or Basecamp",
    ],
    competitorStillWins: `you want your brand on a client portal, the WordPress plugin, or a team of more than ${proSeats} people on one hosted bill.`,
    verdict:
      "The pick when client feedback has to reach your code and your AI agent, with no credits on top of the plan.",
    vsLink: {
      href: "/vs/atarim",
      label: "FasterFixes vs Atarim, in detail",
    },
  },
  {
    ...VENDOR_FACTS.bugherd,
    tag: "Best for non-technical clients",
    bestFor:
      "Agencies who want clients to pin comments on a live site and follow each one on a built-in task board.",
    edge: "The simplest client experience, with no AI credits",
    summary: `The longest-standing visual feedback tool for agencies. Clients pin a comment on the page, and each one lands as a card on BugHerd's own Kanban board with a screenshot, the URL and browser data. Standard is ${formatPrice(bugherd.plans.standard)} a month for ${bugherd.plans.standard.seats} members, then ${formatPrice(bugherd.otherPrices.extraSeat)} for each extra one, and guests are unlimited on every plan.`,
    pros: [
      "Unlimited guests and projects on every plan",
      "Simple enough for clients who never used a feedback tool",
      "Built-in Kanban board, with a client view of progress",
      "A WordPress plugin and a Chrome extension, like Atarim",
    ],
    cons: [
      "No free plan, only a 7-day trial",
      `Per-member pricing: ${formatPrice(bugherd.otherPrices.extraSeat)} a month for each member past ${bugherd.plans.standard.seats}`,
      `Jira and Linear only from Premium, at ${formatPrice(bugherd.plans.premium)} a month`,
      "Console logs and session replay also wait for Premium",
    ],
    competitorStillWins: `your team is large: Atarim ${atarimPro.name} covers up to ${atarimPro.seats} seats at one price, where BugHerd bills each member.`,
    verdict:
      "The proven choice for client reviews, without the AI layer and its credits.",
  },
  {
    ...VENDOR_FACTS.markerIo,
    tag: "Best for Jira and Linear teams",
    bestFor:
      "Agencies and product teams who need structured bug reports in the issue tracker they already run.",
    edge: "Two-way tracker sync and session replay",
    summary: `The most polished bug reporting tool for teams already in Jira, Linear or GitHub. Reporters submit through the widget for free, and seats are for your internal team. Starter is ${formatPrice(markerIo.plans.starter)} a month (${formatBilledYearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats. Team, at ${formatPrice(markerIo.plans.team)} a month (${formatBilledYearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
    pros: [
      "Unlimited reporters, with no account required",
      "Two-way sync with Jira, Linear, GitHub, GitLab, Asana, ClickUp and more",
      "Session replay, console logs and network requests on Team",
      "An MCP server on all plans",
    ],
    cons: [
      `No free plan: ${formatPrice(markerIo.plans.starter)}/mo is the floor`,
      "Starter caps pageviews at 5,000 a month",
      "Guests with dashboard access take a paid seat",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want AI reviews of design, SEO and accessibility, or a client portal rather than a tracker.",
    verdict: "The best two-way tracker sync in this category, at a premium.",
  },
  {
    ...VENDOR_FACTS.feedbucket,
    tag: "Best integration breadth",
    bestFor:
      "Agencies who want client feedback in whichever tool each project uses, from Jira to Basecamp.",
    edge: "Every integration on every plan, no AI add-ons",
    summary: `A website feedback widget with unlimited projects and client reporters. Pro is ${formatPrice(feedbucket.plans.pro)} a month for ${feedbucket.plans.pro.seats} members, Business is ${formatPrice(feedbucket.plans.business)} for ${feedbucket.plans.business.seats}, and every integration, from Jira and Linear to Basecamp, is on every plan.`,
    pros: [
      "All integrations on every plan",
      "Unlimited projects and client reporters",
      `${feedbucket.plans.business.seats} members on Business, at ${formatPrice(feedbucket.plans.business)} a month`,
      "14-day trial without a card",
    ],
    cons: [
      "No free plan",
      `Only ${feedbucket.plans.pro.seats} members on Pro`,
      "No AI reviews",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want AI design and SEO reviews, or more than 25 people on one plan.",
    verdict:
      "Wide integration coverage at a predictable price, for agencies who skip the AI.",
  },
  {
    ...VENDOR_FACTS.ruttl,
    tag: "Best for design reviews on a budget",
    bestFor:
      "Small design teams and freelancers who leave exact CSS values for developers, not vague annotations.",
    edge: "A free plan and live CSS edits on the page",
    summary: `A lightweight visual feedback tool with live CSS editing: reviewers change font sizes, colors and spacing on the page and share the exact values. Basic is free for up to 5 users, 1 project and 5 pages. Pro is ${formatPrice(ruttl.plans.pro)} per user a month, with unlimited projects and pages.`,
    pros: [
      "Live CSS editing, unique in this category",
      "A free plan for a single client engagement",
      "No account needed for clients: share a link",
      "PDF and image review alongside websites",
    ],
    cons: [
      `Per-user pricing: ${formatAmount(ruttl.plans.pro.amount * 5, "USD")}/mo for a team of five`,
      "User reviews report bugs on password-protected staging sites",
      "Jira, Slack and ClickUp tasks link back to Ruttl rather than sync the feedback",
      "No console logs, network requests or session replay",
    ],
    competitorStillWins: `your team has more than three or four people: at ${formatPrice(ruttl.plans.pro)} per user, Ruttl passes Atarim's flat ${formatPrice(atarimPro)} quickly.`,
    verdict:
      "Good value for small design reviews, light once the bug is in the code.",
  },
  {
    ...MARKUP_IO_REVIEW,
    competitorStillWins:
      "you only review websites and want AI reviews and a task board around each comment.",
  },
  {
    ...VENDOR_FACTS.userback,
    tag: "Best for SaaS product teams",
    bestFor:
      "SaaS product teams who close the full loop, from bug report to NPS survey to feature request portal.",
    edge: "Session replay, NPS surveys and a feature portal",
    summary: `A feedback platform for SaaS product teams: visual feedback, session replay, NPS surveys and a feature portal in one place. Team is ${formatPrice(userback.plans.team)} a month (${formatBilledYearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${formatBilledYearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs and network requests.`,
    pros: [
      "A free plan for 2 seats and 2 projects",
      "Feature portal and NPS or CSAT surveys built in",
      "Session replay on Business",
      "An MCP server for AI agent workflows",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Developer context starts on Business, at ${formatBilledYearly(userback.plans.business)}/mo billed yearly`,
      "Built for product feedback more than client website reviews",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you review client websites and want a client portal with your brand on it.",
    verdict:
      "The right call when feedback comes from the users of a product, not only from clients.",
  },
  {
    ...USERSNAP_REVIEW,
    summary: `An enterprise feedback platform strong on in-product surveys and stakeholder feedback loops. Starter is ${formatPrice(usersnap.plans.starter)} a month (${formatBilledYearly(usersnap.plans.starter)} billed yearly) for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. Growth, at ${formatPrice(usersnap.plans.growth)} a month (${formatBilledYearly(usersnap.plans.growth)} billed yearly), has unlimited seats and ${usersnap.plans.growth.projects} projects.`,
  },
  {
    ...VENDOR_FACTS.gleap,
    tag: "Best all-in-one for SaaS",
    bestFor:
      "SaaS teams who want live chat, bug reporting, session replay, surveys and a public roadmap on one bill.",
    edge: "Live chat, an AI support agent and mobile SDKs",
    summary: `Customer support and feedback in one widget: bug reports, live chat, the Kai AI agent, surveys and a roadmap. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${formatBilledYearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project. Team is ${formatPrice(gleap.plans.team)} (${formatBilledYearly(gleap.plans.team)} billed yearly) for unlimited seats, with session replay and every integration. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      `Unlimited seats from Team, at ${formatBilledYearly(gleap.plans.team)}/mo billed yearly`,
      "Kai answers user questions from your knowledge base, around the clock",
      "Session replay on bug reports, from Team",
      "iOS, Android, Flutter and React Native SDKs",
    ],
    cons: [
      `No free plan: Hobby is ${formatBilledYearly(gleap.plans.hobby)}/mo billed yearly, for 1 seat`,
      "More than you need for client website feedback",
      "AI conversations are a variable cost, like Atarim's credits",
      `No integrations on Hobby: Jira, Linear and GitHub start on Team, at ${formatBilledYearly(gleap.plans.team)}/mo billed yearly`,
    ],
    competitorStillWins:
      "you only need clients to annotate a site, without a support desk around it.",
    verdict:
      "A support desk that also captures bugs, more than a feedback tool.",
  },
];

export const atarimAlternativePicks: AlternativePick[] = [
  {
    need: "Your developers fix the bugs",
    toolId: "fasterfixes",
    reason:
      "Console logs, network requests and the DOM selector on every report, and an MCP server for the fix.",
  },
  {
    need: "You want to own your data",
    toolId: "fasterfixes",
    reason:
      "Self-host the dashboard, API and MCP server under AGPL-3.0, with your own database.",
  },
  {
    need: "Your clients are not technical",
    toolId: "bugherd",
    reason:
      "Pin a comment, follow it on a board: the simplest flow on this list.",
  },
  {
    need: "Reports must reach Jira or Linear",
    toolId: "marker-io",
    reason: "The best two-way sync, and clients report with no account at all.",
  },
  {
    need: "Each client project uses a different tool",
    toolId: "feedbucket",
    reason: "Every integration, from Jira to Basecamp, on every plan.",
  },
  {
    need: "You review PDFs and videos, not only websites",
    toolId: "markup-io",
    reason: "30+ file types in one workspace, for a flat price.",
  },
];
