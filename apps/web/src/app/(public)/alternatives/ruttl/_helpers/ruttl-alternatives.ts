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
  ruttl,
  bugherd,
  markerIo,
  feedbucket,
  userback,
  gleap,
  atarim,
  usersnap,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const RUTTL_ALTERNATIVES_CHECKED_ON = "December 2026";

export const ruttlPro = ruttl.plans.pro;
// Ruttl prices per user: the team size every page quotes it for.
export const RUTTL_TEAM_SIZE = 5;
export const ruttlTeamMonthly = formatAmount(
  ruttlPro.amount * RUTTL_TEAM_SIZE,
  "USD",
);

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const ruttlAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and solo developers who want the fix, not only the comment, with feedback that reaches Claude Code, Cursor or Codex.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "Developer context, two-way tracker sync and self-hosting from $0",
    summary: `An open-source website feedback widget built for developers. Clients comment on the live site from the widget, with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, the browser environment, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members, Agency is $${agencyPrice} for unlimited members, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "MCP server: your AI agent fetches new feedback, locates the component, applies the fix and marks it resolved",
      `Flat pricing: $${proPrice}/mo for a ${proSeats}-person team, where Ruttl Pro is ${ruttlTeamMonthly}/mo`,
      "Console logs, network requests and a one-minute Recording on every report, on every plan",
      "Two-way sync with GitHub, Linear, Jira and Trello, with no Zapier in between",
      "Self-hosted under AGPL-3.0, widget packages under MIT: no vendor lock-in",
    ],
    cons: [
      "No live CSS editing, and no review of PDFs or images",
      "No mobile SDK: the widget is web only",
      `The hosted free plan stops at ${freeFeedbacks} feedback items, tight for a real client review cycle`,
      "Newer product: a smaller community than the established tools",
    ],
    competitorStillWins:
      "you review mobile apps, PDFs or images, or your designers adjust CSS inside the review tool.",
    verdict:
      "The shortest route from a client comment to the line of code behind it, as long as the work is on the web.",
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl, in detail" },
    highlight: true,
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for client task boards",
    bestFor:
      "Agencies whose non-technical clients want to follow each request on a board of their own.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "7 days",
    selfHosted: false,
    edge: "A client-facing task board, and five members for less than Ruttl's five users",
    summary: `The reference tool for feedback pinned to a page element, with a Kanban board that turns each pin into a task. ${bugherd.plans.standard.name} is ${formatPrice(bugherd.plans.standard)} a month (${yearly(bugherd.plans.standard)} billed yearly) for ${bugherd.plans.standard.seats} members, then ${formatPrice(bugherd.otherPrices.extraSeat)} per extra member. Client users are unlimited on every plan.`,
    pros: [
      "Unlimited client users on every plan",
      "A Kanban board, with a client-facing view from Premium",
      "GitHub and Trello on every plan",
      "A Chrome extension for sites you cannot add a script to",
    ],
    cons: [
      "No free plan, only a 7-day trial",
      `Linear and Jira start on ${bugherd.plans.premium.name}, at ${formatPrice(bugherd.plans.premium)}/mo`,
      "No console logs, network requests or session replay",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you review PDFs, images or uploaded video, or one or two reviewers are enough.",
    verdict: "The calmest client experience on this list, priced for it.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira-heavy teams",
    bestFor:
      "Agencies managing many client websites who need complete bug reports in Jira, Linear or GitHub.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Session replay, console logs and two-way tracker sync",
    summary: `A mature bug reporting tool built around sending a complete issue to your tracker. Starter is ${formatPrice(markerIo.plans.starter)} a month (${yearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats, with GitHub and Linear. Team, at ${formatPrice(markerIo.plans.team)} a month (${yearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
    pros: [
      "Unlimited reporters, with no account required",
      "Two-way sync with Jira, Linear, GitHub, GitLab, Asana and ClickUp",
      "Session replay, console logs and network requests on Team",
      "MCP server on all plans",
    ],
    cons: [
      `No free plan: ${formatPrice(markerIo.plans.starter)}/mo is the floor`,
      `Jira, replay and console logs need Team, at ${formatPrice(markerIo.plans.team)}/mo`,
      "Guests with dashboard access take a paid seat",
      "No self-hosted option",
    ],
    competitorStillWins: `your budget covers two reviewers: at ${formatPrice(ruttlPro)} a user, Ruttl stays under Marker.io's entry plan.`,
    verdict:
      "The strongest developer context among the commercial tools, at commercial prices.",
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "feedbucket",
    name: "Feedbucket",
    tag: "Best for a simple client handoff",
    bestFor:
      "Agencies who want client feedback to land in whichever tracker each project uses, with little setup.",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "Jira, Linear and GitHub on every plan",
    summary: `A stripped-back feedback widget: a client clicks, comments, and the item appears in your tracker. Pro is ${formatPrice(feedbucket.plans.pro)} a month for ${feedbucket.plans.pro.seats} members, with unlimited projects and client reporters. Business, at ${formatPrice(feedbucket.plans.business)} a month for ${feedbucket.plans.business.seats} members, adds console logs.`,
    pros: [
      "Every integration on every plan, from Jira and Linear to GitHub and ClickUp",
      "Unlimited projects and client reporters",
      "14-day trial without a card",
    ],
    cons: [
      "No free plan",
      `Only ${feedbucket.plans.pro.seats} members on Pro`,
      `Console logs start on Business, at ${formatPrice(feedbucket.plans.business)}/mo`,
      "No self-hosted option",
    ],
    competitorStillWins:
      "you annotate PDFs, images or video, or need a free plan to start today.",
    verdict:
      "The shortest path from client comment to tracked issue, with the least configuration.",
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Best free plan for SaaS teams",
    bestFor:
      "SaaS product teams who want bug reports, session replay, NPS surveys and a feature portal in one place.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan with 2 projects, session replay and surveys",
    summary: `A feedback platform for product teams: visual feedback, session replay, NPS surveys and a feature portal. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs, network requests and two-way Jira and ClickUp sync.`,
    pros: [
      "A free plan for 2 seats and 2 projects, with no expiry",
      "Session replay, console logs and network requests on Business",
      "Feature portal and NPS or CSAT surveys built in",
      "MCP server for AI agent workflows",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Developer context starts on Business, at ${formatPrice(userback.plans.business)}/mo`,
      "Built for product feedback more than client website reviews",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you annotate PDFs and images, or want comments on a free project to stay readable past a week.",
    verdict:
      "The best free entry point here, with the developer tools one tier up.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best for in-app support",
    bestFor:
      "SaaS teams who want bug reporting, live chat, an AI chatbot and a roadmap on one bill.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, no card",
    selfHosted: false,
    edge: "In-app bug reports with console logs, live chat and mobile SDKs",
    summary: `Customer support and feedback in one widget: bug reports, live chat, the Kai AI chatbot, surveys and a roadmap. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${yearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat. Growth is ${formatPrice(gleap.plans.growth)} (${yearly(gleap.plans.growth)} billed yearly) for ${gleap.plans.growth.seats} seats and adds session replay and console logs. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      "Session replay and console logs on bug reports, from Growth",
      "iOS, Android, Flutter and React Native SDKs",
      "Jira, Linear and GitHub from Growth",
      "EU or US hosting, chosen at signup",
    ],
    cons: [
      "No free plan, and a single seat on Hobby",
      "AI conversations are a variable cost to budget for",
      "More than you need for website feedback",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you only need reviewers to annotate pages and designs, without a support desk around them.",
    verdict:
      "Excellent when support and bug reports belong in the same SaaS tool, heavy for website reviews.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  {
    id: "atarim",
    name: "Atarim",
    tag: "Best for WordPress agencies",
    bestFor:
      "WordPress agencies who want AI design reviews and a flat price for the whole team.",
    startingPrice: `Free, then ${formatPrice(atarim.plans.pro)}/mo Pro`,
    freePlan: { type: "yes", note: "1 project, 200 AI credits" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "One flat plan for up to 100 seats",
    summary: `A visual collaboration platform with an AI layer of specialist agents, built for WordPress agencies and now working on any URL. Pro is ${formatPrice(atarim.plans.pro)} a month, or ${yearly(atarim.plans.pro)} billed yearly, for up to ${atarim.plans.pro.projects.toLocaleString("en-US")} projects and ${atarim.plans.pro.seats} seats, with 5,000 AI credits a month. Extra credits cost ${formatPrice(atarim.otherPrices.aiCreditsPerThousand)} per 1,000.`,
    pros: [
      "No per-seat math: one plan covers up to 100 seats",
      "AI agents review design, SEO and UX",
      "A free MCP server for Claude, Codex and other clients",
      "Unlimited guests on every plan",
    ],
    cons: [
      "AI credits are the meter, harder to forecast than seats",
      "The free plan is 1 project and 200 AI credits, once",
      "Console logs, network requests and session replay are not documented",
      "No self-hosted option",
    ],
    competitorStillWins:
      "your stack is not WordPress and a small team fits a per-user price you can predict.",
    verdict:
      "The right shape for a WordPress agency, a heavy one for a Next.js shop.",
    vsLink: { href: "/vs/atarim", label: "FasterFixes vs Atarim" },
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
    edge: "Console and network errors on every plan, unlimited seats from Growth",
    summary: `An enterprise feedback platform with complete developer context from the entry plan. Starter is ${formatPrice(usersnap.plans.starter)} a month (${formatAmount(usersnap.plans.starter.billedYearlyAmount, "EUR")} billed yearly) for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. Growth, at ${formatPrice(usersnap.plans.growth)} a month (${formatAmount(usersnap.plans.growth.billedYearlyAmount, "EUR")} billed yearly), has unlimited seats and ${usersnap.plans.growth.projects} projects.`,
    pros: [
      "Console and network errors captured on every plan",
      "Two-way sync with Jira, Azure DevOps, Asana and Linear",
      "Targeted in-product surveys and stakeholder portals",
      "Unlimited seats from Growth",
    ],
    cons: [
      `Starter covers ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects only`,
      "No free plan, a free trial only",
      "Priced in euros",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you price in dollars, or need PDF, image and video review in the same tool.",
    verdict:
      "The most complete developer context per euro, if you work in euros.",
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
];

export const ruttlAlternativePicks: AlternativePick[] = [
  {
    need: "Feedback data must stay on your own server",
    toolId: "fasterfixes",
    reason:
      "Self-host the dashboard, API and MCP server under AGPL-3.0, for $0.",
  },
  {
    need: "Reports must land in GitHub or Linear",
    toolId: "fasterfixes",
    reason: `Two-way sync with GitHub, Linear, Jira and Trello, and an MCP server for your agent, from $${proPrice}/mo flat.`,
  },
  {
    need: "Your client wants a board to follow",
    toolId: "bugherd",
    reason: "A Kanban board with unlimited client users on every plan.",
  },
  {
    need: "Jira stays the source of truth",
    toolId: "marker-io",
    reason: "Jira, session replay and console logs together on Team.",
  },
  {
    need: "Per-seat pricing must stop mattering",
    toolId: "atarim",
    reason: `${formatPrice(atarim.plans.pro)}/mo covers up to ${atarim.plans.pro.seats} seats.`,
  },
  {
    need: "Console logs on the entry plan, in euros",
    toolId: "usersnap",
    reason: `Included from ${formatPrice(usersnap.plans.starter)}/mo, with two-way Jira and Azure DevOps sync.`,
  },
];
