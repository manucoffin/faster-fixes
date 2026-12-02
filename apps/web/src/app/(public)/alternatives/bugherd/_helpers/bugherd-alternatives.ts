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
  bugherd,
  markerIo,
  userback,
  atarim,
  gleap,
  ruttl,
  markupIo,
  usersnap,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const BUGHERD_ALTERNATIVES_CHECKED_ON = "December 2026";

export const bugherdStandard = bugherd.plans.standard;
export const bugherdStudio = bugherd.plans.studio;
export const bugherdPremium = bugherd.plans.premium;
export const bugherdExtraSeat = bugherd.otherPrices.extraSeat;

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const bugherdAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and solo developers who want feedback to reach Claude Code, Cursor or Windsurf without copying context by hand.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "MCP server, developer context and self-hosting from $0",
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
    highlight: true,
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira and Linear teams",
    bestFor:
      "Agencies managing 3 to 50 client websites who need structured bug reports in their existing issue tracker.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Session replay, console logs and two-way tracker sync",
    summary: `The most polished bug reporting tool for teams already in Jira, Linear or GitHub. Reporters submit through the widget for free, and seats are for your internal team. Starter is ${formatPrice(markerIo.plans.starter)} a month (${yearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats and up to 10 projects. Team, at ${formatPrice(markerIo.plans.team)} a month (${yearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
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
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Best for SaaS product teams",
    bestFor:
      "SaaS product teams who close the full loop, from bug report to NPS survey to feature request portal, without stitching tools together.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan, session replay and NPS surveys",
    summary: `A feedback platform for SaaS product teams: visual feedback, session replay, NPS surveys and a feature portal in one place. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs and network requests.`,
    pros: [
      "A free plan for 2 seats and 2 projects",
      "Feature portal and NPS or CSAT surveys built in",
      "Session replay on Business",
      "MCP server for AI agent workflows",
      "SOC 2 Type II certified",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Developer context starts on Business, at ${yearly(userback.plans.business)}/mo billed yearly`,
      "Some screenshot features need a browser extension on lower tiers",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you review client websites and want a simple board, not a product feedback suite.",
    verdict:
      "The right call when feedback comes from the users of a product, not only from clients.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "atarim",
    name: "Atarim",
    tag: "Best for WordPress agencies",
    bestFor:
      "WordPress agencies and creative teams who want AI design reviews, SEO audits and accessibility checks in the feedback workflow.",
    startingPrice: `Free, then ${formatPrice(atarim.plans.pro)}/mo Pro`,
    freePlan: { type: "yes", note: "1 project, 200 AI credits" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "AI reviews and one flat plan up to 100 seats",
    summary: `A visual collaboration platform with an AI InnerCircle of six specialist agents. Built for WordPress agencies, it now works on any URL. Pro is ${formatPrice(atarim.plans.pro)} a month, or ${yearly(atarim.plans.pro)} billed yearly, for up to ${atarim.plans.pro.projects.toLocaleString("en-US")} projects and ${atarim.plans.pro.seats} seats, with 5,000 AI credits a month. Extra credits cost ${formatPrice(atarim.otherPrices.aiCreditsPerThousand)} per 1,000.`,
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
    vsLink: { href: "/vs/atarim", label: "FasterFixes vs Atarim" },
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best all-in-one for SaaS",
    bestFor:
      "SaaS teams who want live chat, bug reporting, session replay, NPS surveys and a public roadmap on one bill.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    edge: "Live chat, an AI chatbot and mobile SDKs",
    summary: `Customer support and feedback in one widget: bug reports, live chat, the Kai AI chatbot, surveys and a roadmap. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${yearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project. Growth is ${formatPrice(gleap.plans.growth)} (${yearly(gleap.plans.growth)} billed yearly) for ${gleap.plans.growth.seats} seats, then ${formatPrice(gleap.otherPrices.extraSeat)} per seat, and Pro is ${formatPrice(gleap.plans.pro)} (${yearly(gleap.plans.pro)} billed yearly) for unlimited seats. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      `Unlimited seats on Pro, at ${yearly(gleap.plans.pro)}/mo billed yearly`,
      "Kai answers user questions from your knowledge base, around the clock",
      "Session replay and console logs on bug reports, from Growth",
      "iOS, Android, Flutter and React Native SDKs",
      "A public roadmap with feature voting",
    ],
    cons: [
      `No free plan: Hobby is ${yearly(gleap.plans.hobby)}/mo billed yearly, for 1 seat`,
      "More than you need for website feedback",
      "AI conversations are a variable cost to budget for",
      `Past ${gleap.plans.growth.seats} seats, Growth adds ${formatPrice(gleap.otherPrices.extraSeat)} a seat each month`,
    ],
    competitorStillWins:
      "you only need clients to annotate a staging site, without a support desk around it.",
    verdict:
      "A support desk that also captures bugs, more than a feedback tool.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  {
    id: "ruttl",
    name: "Ruttl",
    tag: "Best for live CSS edits",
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
      "you only review websites and want each comment to land as a task on a board.",
    verdict: "The pick for agencies who review far more than websites.",
    vsLink: { href: "/vs/markup-io", label: "FasterFixes vs Markup.io" },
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
    summary: `An enterprise feedback platform used by Red Hat, LEGO and Harvard, strong on in-product surveys and stakeholder feedback loops. Starter is ${formatPrice(usersnap.plans.starter)} a month (${formatAmount(usersnap.plans.starter.billedYearlyAmount, "EUR")} billed yearly) for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. Growth, at ${formatPrice(usersnap.plans.growth)} a month (${formatAmount(usersnap.plans.growth.billedYearlyAmount, "EUR")} billed yearly), has unlimited seats and ${usersnap.plans.growth.projects} projects.`,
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
    reason: `Pro covers unlimited seats for ${yearly(gleap.plans.pro)}/mo billed yearly.`,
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
