import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES as PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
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
const {
  atarim,
  bugherd,
  markerIo,
  feedbucket,
  ruttl,
  markupIo,
  userback,
  usersnap,
  gleap,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const ATARIM_ALTERNATIVES_CHECKED_ON = "December 2026";

export const atarimPro = atarim.plans.pro;
export const atarimAiCredits = atarim.otherPrices.aiCreditsPerThousand;

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const atarimAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and solo developers who fix client sites themselves and want feedback to reach Claude Code, Cursor or Codex with the code context attached.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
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
    highlight: true,
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for non-technical clients",
    bestFor:
      "Agencies who want clients to pin comments on a live site and follow each one on a built-in task board.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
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
      "No console logs, network requests or session replay",
    ],
    competitorStillWins: `your team is large: Atarim ${atarimPro.name} covers up to ${atarimPro.seats} seats at one price, where BugHerd bills each member.`,
    verdict:
      "The proven choice for client reviews, without the AI layer and its credits.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira and Linear teams",
    bestFor:
      "Agencies and product teams who need structured bug reports in the issue tracker they already run.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Two-way tracker sync and session replay",
    summary: `The most polished bug reporting tool for teams already in Jira, Linear or GitHub. Reporters submit through the widget for free, and seats are for your internal team. Starter is ${formatPrice(markerIo.plans.starter)} a month (${yearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats. Team, at ${formatPrice(markerIo.plans.team)} a month (${yearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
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
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "feedbucket",
    name: "Feedbucket",
    tag: "Best integration breadth",
    bestFor:
      "Agencies who want client feedback in whichever tool each project uses, from Jira to Basecamp.",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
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
      "No AI reviews and no MCP server",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want AI design and SEO reviews, or more than 25 people on one plan.",
    verdict:
      "Wide integration coverage at a predictable price, for agencies who skip the AI.",
  },
  {
    id: "ruttl",
    name: "Ruttl",
    tag: "Best for design reviews on a budget",
    bestFor:
      "Small design teams and freelancers who leave exact CSS values for developers, not vague annotations.",
    startingPrice: `Free, then ${formatPrice(ruttl.plans.pro)}/user/mo`,
    freePlan: { type: "yes", note: "1 project, 5 pages" },
    trial: "Free plan instead",
    selfHosted: false,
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
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  {
    id: "markup-io",
    name: "Markup.io",
    tag: "Best for mixed formats",
    bestFor:
      "Creative and marketing agencies who review websites, PDFs, videos and design files in one place.",
    startingPrice: `${formatPrice(markupIo.plans.pro)}/mo flat`,
    freePlan: { type: "no" },
    trial: "14 days",
    selfHosted: false,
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
    competitorStillWins:
      "you only review websites and want AI reviews and a task board around each comment.",
    verdict: "The pick for agencies who review far more than websites.",
    vsLink: { href: "/vs/markup-io", label: "FasterFixes vs Markup.io" },
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Best for SaaS product teams",
    bestFor:
      "SaaS product teams who close the full loop, from bug report to NPS survey to feature request portal.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "Session replay, NPS surveys and a feature portal",
    summary: `A feedback platform for SaaS product teams: visual feedback, session replay, NPS surveys and a feature portal in one place. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs and network requests.`,
    pros: [
      "A free plan for 2 seats and 2 projects",
      "Feature portal and NPS or CSAT surveys built in",
      "Session replay on Business",
      "An MCP server for AI agent workflows",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Developer context starts on Business, at ${yearly(userback.plans.business)}/mo billed yearly`,
      "Built for product feedback more than client website reviews",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you review client websites and want a client portal with your brand on it.",
    verdict:
      "The right call when feedback comes from the users of a product, not only from clients.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "usersnap",
    name: "Usersnap",
    tag: "Best for enterprise product teams",
    bestFor:
      "Enterprise product teams who run in-app surveys, user acceptance testing and stakeholder reviews.",
    startingPrice: `${formatPublishedPrice(usersnap.plans.starter, "/mo")}, ${usersnap.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "Free trial",
    selfHosted: false,
    edge: "In-product surveys and unlimited seats from Growth",
    summary: `An enterprise feedback platform strong on in-product surveys and stakeholder feedback loops. Starter is ${formatPrice(usersnap.plans.starter)} a month (${formatAmount(usersnap.plans.starter.billedYearlyAmount, "EUR")} billed yearly) for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. Growth, at ${formatPrice(usersnap.plans.growth)} a month (${formatAmount(usersnap.plans.growth.billedYearlyAmount, "EUR")} billed yearly), has unlimited seats and ${usersnap.plans.growth.projects} projects.`,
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
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best all-in-one for SaaS",
    bestFor:
      "SaaS teams who want live chat, bug reporting, session replay, surveys and a public roadmap on one bill.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    edge: "Live chat, an AI support agent and mobile SDKs",
    summary: `Customer support and feedback in one widget: bug reports, live chat, the Kai AI agent, surveys and a roadmap. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${yearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project. Growth is ${formatPrice(gleap.plans.growth)} (${yearly(gleap.plans.growth)} billed yearly) for ${gleap.plans.growth.seats} seats, then ${formatPrice(gleap.otherPrices.extraSeat)} per seat. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      `Unlimited seats on Pro, at ${yearly(gleap.plans.pro)}/mo billed yearly`,
      "Kai answers user questions from your knowledge base, around the clock",
      "Session replay and console logs on bug reports, from Growth",
      "iOS, Android, Flutter and React Native SDKs",
    ],
    cons: [
      `No free plan: Hobby is ${yearly(gleap.plans.hobby)}/mo billed yearly, for 1 seat`,
      "More than you need for client website feedback",
      "AI conversations are a variable cost, like Atarim's credits",
      `Past ${gleap.plans.growth.seats} seats, Growth adds ${formatPrice(gleap.otherPrices.extraSeat)} a seat each month`,
    ],
    competitorStillWins:
      "you only need clients to annotate a site, without a support desk around it.",
    verdict:
      "A support desk that also captures bugs, more than a feedback tool.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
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
