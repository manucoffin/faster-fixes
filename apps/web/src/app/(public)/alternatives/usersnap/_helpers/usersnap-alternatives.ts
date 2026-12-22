import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES as PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type {
  AlternativePick,
  AlternativeTool,
} from "../../_types/alternative-tool";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const { seats: proSeats, projects: proProjects } =
  PLAN_LIMITS[SubscriptionPlanName.Pro];
const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const {
  usersnap,
  markerIo,
  bugherd,
  userback,
  feedbucket,
  gleap,
  ruttl,
  atarim,
  markupIo,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const USERSNAP_ALTERNATIVES_CHECKED_ON = "December 2026";

export const usersnapStarter = usersnap.plans.starter;
export const usersnapGrowth = usersnap.plans.growth;

// Ruttl prices per user: the team size the page quotes it for.
const RUTTL_TEAM_SIZE = 5;
const ruttlTeamMonthly = formatAmount(
  ruttl.plans.pro.amount * RUTTL_TEAM_SIZE,
  "USD",
);

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const usersnapAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for developer teams",
    bestFor:
      "Dev agencies and developers who want each report to arrive complete, ready for a tracker or a coding agent.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "Self-hosted for $0, flat pricing and reports an AI agent can act on",
    summary: `An open-source feedback widget, and the only tool on this list you can self-host. Clients comment on the live site with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members and ${proProjects} projects, Agency is $${agencyPrice} with neither limit, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "MCP server: Claude Code, Cursor or Codex reads the feedback, fixes it and sets its status",
      `Flat pricing: ${proSeats} people and ${proProjects} projects cost $${proPrice}/mo, where Usersnap needs Growth at ${formatPrice(usersnapGrowth)}/mo`,
      "The DOM selector, console logs, network requests and a one-minute Recording on every report, on every plan",
      "Two-way sync with GitHub, Linear, Jira and Trello",
      "Self-hosted under AGPL-3.0, widget packages under MIT",
    ],
    cons: [
      "No surveys, NPS, public roadmap or idea voting",
      "No browser extension, mobile SDK or SSO",
      `The hosted free plan stops at ${free.feedbacks} feedback items, and tracker sync starts on Pro`,
      "Newer product: a smaller community than the established tools",
    ],
    competitorStillWins:
      "you need in-app surveys, a public roadmap or AI sentiment analysis in the same tool.",
    verdict:
      "The shortest route from a client comment to a merged fix, on a bill that does not grow with each project.",
    vsLink: {
      href: "/vs/usersnap",
      label: "FasterFixes vs Usersnap, in detail",
    },
    highlight: true,
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira-heavy teams",
    bestFor:
      "Teams whose work already lives in Jira, and who want visual reports to land there without copy and paste.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Session replay, and two-way sync that covers GitHub and GitLab",
    summary: `A mature bug reporting tool that turns a click on a live page into a complete issue in your tracker. Starter is ${formatPrice(markerIo.plans.starter)} a month (${yearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} seats, with GitHub and Linear. Team, at ${formatPrice(markerIo.plans.team)} a month (${yearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} seats, adds Jira, session replay, console logs and network requests.`,
    pros: [
      "Two-way sync with Jira, Linear, GitHub, GitLab, Asana and ClickUp",
      "Unlimited reporters on every plan, with no account required",
      "Session replay, console logs and network requests on Team",
      "MCP server on all plans",
    ],
    cons: [
      "No free plan, only a 15-day trial",
      `Jira, replay and console logs need Team, at ${formatPrice(markerIo.plans.team)}/mo`,
      "No surveys or public roadmap",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you need surveys or a roadmap, or console logs and Jira on the entry plan.",
    verdict: "The safest pick for a team that already argues in Jira tickets.",
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for client task boards",
    bestFor:
      "Agencies whose clients would rather follow progress on a board than in a ticket queue.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "7 days",
    selfHosted: false,
    edge: "A Kanban board and unlimited client users on every plan",
    summary: `Clients pin a comment on the live page and it becomes a card on BugHerd's own Kanban board. ${bugherd.plans.standard.name} is ${formatPrice(bugherd.plans.standard)} a month (${yearly(bugherd.plans.standard)} billed yearly) for ${bugherd.plans.standard.seats} members, ${bugherd.plans.studio.name} is ${formatPrice(bugherd.plans.studio)} for ${bugherd.plans.studio.seats} and ${bugherd.plans.premium.name} ${formatPrice(bugherd.plans.premium)} for ${bugherd.plans.premium.seats}. Projects and client users are unlimited, where Usersnap sizes each plan by projects.`,
    pros: [
      "Unlimited projects and client users on every plan",
      "A Kanban board clients follow without training",
      "GitHub and Trello on every plan",
      "A Chrome extension for sites you cannot add a script to",
    ],
    cons: [
      "No free plan, only a 7-day trial",
      `Console logs and session replay need ${bugherd.plans.premium.name}`,
      `Jira and Linear start on ${bugherd.plans.premium.name}, at ${formatPrice(bugherd.plans.premium)}/mo`,
      "No self-hosted option",
    ],
    competitorStillWins:
      "you need console errors on the entry plan, or want surveys next to the board.",
    verdict:
      "The board clients actually open, with the detail developers ask for kept on Premium.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Closest to Usersnap",
    bestFor:
      "SaaS teams who want bug reports, NPS surveys and a feature portal without paying for three tools.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan, and session replay on Business",
    summary: `The nearest match to Usersnap's scope: visual feedback, NPS and CSAT surveys and a feature portal, sold by seat instead of by project. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs, network requests and two-way Jira and ClickUp sync.`,
    pros: [
      "A free plan for 2 seats and 2 projects, with no expiry",
      "NPS and CSAT surveys and a feature portal built in",
      "Session replay on Business",
      "MCP server for AI agent workflows",
    ],
    cons: [
      "The free plan hides feedback after 7 days",
      `Replay, console and network logs start on Business, at ${formatPrice(userback.plans.business)}/mo`,
      "No self-hosted option",
    ],
    competitorStillWins:
      "you need console errors on the entry plan, or unlimited seats.",
    verdict:
      "The widest free start on this list, as long as seven days of history is enough to decide.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "feedbucket",
    name: "Feedbucket",
    tag: "Best for a simple client handoff",
    bestFor:
      "Freelancers and small studios who want client feedback in their tracker, with little to configure.",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "Unlimited projects from the first plan",
    summary: `A stripped-back feedback widget: a client clicks, comments, and the item appears in your tracker. Pro is ${formatPrice(feedbucket.plans.pro)} a month for ${feedbucket.plans.pro.seats} members, with unlimited projects and client reporters. Business, at ${formatPrice(feedbucket.plans.business)} a month for ${feedbucket.plans.business.seats} members, adds console logs.`,
    pros: [
      "Every integration on every plan, from Jira and Linear to GitHub",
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
      "you collect feedback from the users of a product, with surveys and a roadmap.",
    verdict:
      "Little to set up and little to outgrow, for studios that only need the annotation.",
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best for in-app support",
    bestFor:
      "Product teams who answer users inside the app and want the same widget to collect bug reports.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, card required",
    selfHosted: false,
    edge: "Live chat, an AI support agent and session replay",
    summary: `A support widget first: live chat, the Kai AI agent, surveys, a roadmap and mobile SDKs, with visual bug reports alongside. Hobby is ${formatPrice(gleap.plans.hobby)} a month (${yearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project, without integrations. Team, at ${formatPrice(gleap.plans.team)} (${yearly(gleap.plans.team)} billed yearly) for unlimited seats, adds session replay and Jira, Linear and GitHub. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      "Live chat and an AI agent next to bug reports",
      "Surveys and a public roadmap, as on Usersnap",
      "iOS, Android, Flutter and React Native SDKs",
      "Unlimited seats and projects from Team",
    ],
    cons: [
      "No free plan, and the 7-day trial asks for a card",
      "A single seat and no integrations on Hobby",
      "AI conversations are a variable cost to budget for",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want surveys and bug reports without running a support desk.",
    verdict:
      "A support desk that files bugs, rather than a bug reporter that chats.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  {
    id: "ruttl",
    name: "Ruttl",
    tag: "Best for design review",
    bestFor:
      "Designers who review pages, PDFs, images and video in one place, and adjust the CSS themselves.",
    startingPrice: `Free, then ${formatPrice(ruttl.plans.pro)}/user/mo`,
    freePlan: { type: "yes", note: "1 project, 5 pages" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "Live CSS editing, plus PDF, image and video review",
    summary: `A visual review tool where designers change CSS on the live page and hand the result to a developer. Basic is free for 1 project and 5 pages. Pro is ${formatPrice(ruttl.plans.pro)} per user a month with unlimited projects, so one or two reviewers pay less than on Usersnap Starter.`,
    pros: [
      "A free plan to start, with no expiry",
      "Live CSS editing inside the review",
      "PDFs, images and uploaded video in the same tool",
    ],
    cons: [
      `Priced per user: ${RUTTL_TEAM_SIZE} people cost ${ruttlTeamMonthly}/mo`,
      "No console logs, network requests or session replay",
      "Jira and Trello sync one way, with no GitHub or Linear",
      "No self-hosted option",
    ],
    competitorStillWins:
      "a developer has to debug from the report, or you run in-app surveys.",
    verdict:
      "The best tool here for a designer's eye, and the lightest for a developer's.",
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  {
    id: "atarim",
    name: "Atarim",
    tag: "Best for WordPress agencies",
    bestFor:
      "WordPress agencies who manage many client sites and want one flat price for the whole team.",
    startingPrice: `Free, then ${formatPrice(atarim.plans.pro)}/mo Pro`,
    freePlan: { type: "yes", note: "1 project, 200 AI credits" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "One plan for up to 100 seats and 1,000 projects",
    summary: `A visual collaboration platform with AI agents that review design, SEO and UX, built for WordPress agencies and now working on any URL. Pro is ${formatPrice(atarim.plans.pro)} a month, or ${yearly(atarim.plans.pro)} billed yearly, for up to ${atarim.plans.pro.seats} seats and ${atarim.plans.pro.projects.toLocaleString("en-US")} projects. Projects stop being the constraint, and AI credits become it.`,
    pros: [
      `Up to ${atarim.plans.pro.projects.toLocaleString("en-US")} projects, where Usersnap ${usersnapGrowth.name} stops at ${usersnapGrowth.projects}`,
      "AI agents review design, SEO and UX",
      "A free MCP server",
      "Unlimited guests on every plan",
    ],
    cons: [
      "AI credits are the meter, harder to forecast than seats",
      "The free plan is 1 project and 200 AI credits, once",
      "Console logs, network requests and session replay are not documented",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you build a product rather than client sites, or the report has to carry console errors.",
    verdict:
      "The lowest cost per seat here, at its best when the sites run WordPress.",
    vsLink: { href: "/vs/atarim", label: "FasterFixes vs Atarim" },
  },
  {
    id: "markup-io",
    name: "Markup.io",
    tag: "Best for mixed formats",
    bestFor:
      "Creative teams who collect sign-off on PDFs, images, videos and live pages.",
    startingPrice: `${formatPrice(markupIo.plans.pro)}/mo flat`,
    freePlan: { type: "no" },
    trial: "14 days",
    selfHosted: false,
    edge: "A flat price for unlimited users, 30+ file types",
    summary: `A flat-rate annotation tool for websites, PDFs, images, videos and HTML emails. Pro starts at ${formatPrice(markupIo.plans.pro)} a month for 50 MarkUps and unlimited users. It is a review surface more than a feedback pipeline: comments collect on the file, and the debugging happens elsewhere.`,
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
      "a developer has to debug from the report, or you want surveys and a roadmap in the same account.",
    verdict: "Unlimited reviewers at a fixed price, for files more than bugs.",
    vsLink: { href: "/vs/markup-io", label: "FasterFixes vs Markup.io" },
  },
];

export const usersnapAlternativePicks: AlternativePick[] = [
  {
    need: "Feedback must stay on your own server",
    toolId: "fasterfixes",
    reason:
      "Self-host the dashboard, API and MCP server under AGPL-3.0, for $0.",
  },
  {
    need: "A coding agent should fix the feedback",
    toolId: "fasterfixes",
    reason:
      "The MCP server lets Claude Code, Cursor or Codex read a report and set its status.",
  },
  {
    need: "Jira is the source of truth",
    toolId: "marker-io",
    reason: "Two-way Jira sync, session replay and console logs on Team.",
  },
  {
    need: "Clients want a board they can follow",
    toolId: "bugherd",
    reason: "A Kanban board with unlimited client users on every plan.",
  },
  {
    need: "Surveys and a feature portal matter too",
    toolId: "userback",
    reason:
      "NPS and CSAT surveys beside bug reports, with a free plan to start.",
  },
  {
    need: "You also run support in the widget",
    toolId: "gleap",
    reason: "Live chat, an AI agent and mobile SDKs around the bug reports.",
  },
];
