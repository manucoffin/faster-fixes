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
const { seats: proSeats, projects: proProjects } =
  PLAN_LIMITS[SubscriptionPlanName.Pro];
const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const {
  markerIo,
  bugherd,
  usersnap,
  feedbucket,
  userback,
  jam,
  gleap,
  ruttl,
  markupIo,
} = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const MARKER_IO_ALTERNATIVES_CHECKED_ON = "December 2026";

export const markerIoStarter = markerIo.plans.starter;
export const markerIoTeam = markerIo.plans.team;
export const markerIoAgency = markerIo.plans.agency;

// Ruttl prices per user: the team size the page quotes it for.
const RUTTL_TEAM_SIZE = 5;
const ruttlTeamMonthly = formatAmount(
  ruttl.plans.pro.amount * RUTTL_TEAM_SIZE,
  "USD",
);

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const markerIoAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for self-hosting and flat pricing",
    bestFor:
      "Developer-led agencies and SaaS teams who want flat pricing, technical context on every report and the option to self-host.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "Self-hosted for $0, with replay, logs and Jira without a Team plan",
    summary: `An open-source feedback widget, and the only tool on this list you can self-host. Clients comment on the live site with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members and ${proProjects} projects, Agency is $${agencyPrice} with neither limit, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "Console logs, network requests and a one-minute Recording on every plan, the free one included",
      `Flat pricing: ${proSeats} people cost $${proPrice}/mo, where Marker.io ${markerIoStarter.name} is ${formatPrice(markerIoStarter)}/mo for ${markerIoStarter.seats}`,
      "Two-way sync with GitHub, Linear, Jira and Trello from Pro",
      "MCP server: Claude Code, Cursor or Codex reads the feedback, fixes it and sets its status",
      "Self-hosted under AGPL-3.0, widget packages under MIT",
    ],
    cons: [
      "No browser extension: the widget has to be installed on the site",
      "No Asana, ClickUp or Monday.com sync, and no SSO",
      "No comments on Figma files, PDFs or images",
      `The hosted free plan stops at ${free.feedbacks} feedback items, and tracker sync starts on Pro`,
    ],
    competitorStillWins:
      "you need Asana or ClickUp sync, SSO, or a browser extension for sites you cannot add a script to.",
    verdict:
      "The default pick when self-hosting, a flat price and developer context matter more than the number of integrations.",
    vsLink: {
      href: "/vs/marker-io",
      label: "FasterFixes vs Marker.io, in detail",
    },
    highlight: true,
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for many client sites",
    bestFor:
      "Agencies managing many client websites who want a simple interface for clients and a Kanban board for the team.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "Free trial",
    selfHosted: false,
    edge: "Unlimited projects on every plan, and more seats at each price",
    summary: `Clients pin a comment on the live page and it becomes a card on BugHerd's own Kanban board. ${bugherd.plans.standard.name} is ${formatPrice(bugherd.plans.standard)} a month (${yearly(bugherd.plans.standard)} billed yearly) for ${bugherd.plans.standard.seats} members, ${bugherd.plans.studio.name} ${formatPrice(bugherd.plans.studio)} for ${bugherd.plans.studio.seats} and ${bugherd.plans.premium.name} ${formatPrice(bugherd.plans.premium)} for ${bugherd.plans.premium.seats}. GitHub, Trello and Slack are included from ${bugherd.plans.standard.name}, while Jira, Linear, session replay and console logs wait for ${bugherd.plans.premium.name}.`,
    pros: [
      `Unlimited projects, where Marker.io ${markerIoStarter.name} stops at ${markerIoStarter.projects}`,
      "Unlimited client users on every plan",
      "A Kanban board clients follow without training",
      `Jira, session replay and console logs for ${formatPrice(bugherd.plans.premium)}/mo, under Marker.io ${markerIoTeam.name}`,
    ],
    cons: [
      `Jira, Linear, Asana and ClickUp need ${bugherd.plans.premium.name}`,
      "Session replay covers 40 seconds at most, on Premium only",
      "No free plan, only a trial",
      "No self-hosted option",
    ],
    competitorStillWins:
      "your work lives in Linear, Asana or ClickUp, which Marker.io connects from its first plan.",
    verdict:
      "Strong for agencies with many clients, as long as Premium is in the budget.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "usersnap",
    name: "Usersnap",
    tag: "Best for Jira from the first plan",
    bestFor:
      "Product teams already working in Jira who want two-way sync and console errors without a higher tier.",
    startingPrice: `${formatPublishedPrice(usersnap.plans.starter, "/mo")}, ${usersnap.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "Free trial, no card",
    selfHosted: false,
    edge: "Two-way Jira sync and console errors on the entry plan",
    summary: `A feedback suite with a bug reporter, in-app surveys and, on higher plans, a public roadmap. Console and network errors, a browser extension and two-way sync with Jira, Linear, Asana and Azure DevOps are included on every plan. ${usersnap.plans.starter.name} is ${formatPublishedPrice(usersnap.plans.starter)} a month for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects, and ${usersnap.plans.growth.name}, at ${formatPublishedPrice(usersnap.plans.growth)}, lifts the seat limit for ${usersnap.plans.growth.projects} projects.`,
    pros: [
      "Two-way Jira, Linear, Asana and Azure DevOps sync on every plan",
      "Console and network errors on every plan",
      "Browser extension, in-app surveys and MCP on every plan",
      `Unlimited seats from ${usersnap.plans.growth.name}`,
    ],
    cons: [
      "No session replay, only a manual screen recording",
      `${usersnap.plans.starter.name} stops at ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects`,
      "No free plan, only a trial",
      "Priced in euros, with no self-hosted option",
    ],
    competitorStillWins:
      "you need session replay rather than a recording the reporter has to start.",
    verdict:
      "The most complete Jira option at entry level, if replay is not a requirement.",
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
  {
    id: "feedbucket",
    name: "Feedbucket",
    tag: "Best for integrations on every plan",
    bestFor:
      "Freelancers and small agencies who want Jira, Linear or GitHub connected without moving up a tier.",
    startingPrice: `${formatPrice(feedbucket.plans.pro)}/mo, ${feedbucket.plans.pro.seats} members`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "Every integration, Jira included, and unlimited projects on every plan",
    summary: `A stripped-back feedback widget: a client clicks, comments, and the item appears in your tracker. Pro is ${formatPrice(feedbucket.plans.pro)} a month for ${feedbucket.plans.pro.seats} members. Business, at ${formatPrice(feedbucket.plans.business)} a month for ${feedbucket.plans.business.seats} members, adds console logs. Projects, client reporters and integrations are the same on both.`,
    pros: [
      "Jira, Linear, GitHub, Asana and ClickUp on every plan",
      "Unlimited projects and client reporters",
      `${feedbucket.plans.business.seats} members and console logs for ${formatPrice(feedbucket.plans.business)}/mo`,
      "MCP connector on every plan",
    ],
    cons: [
      "No session replay on its pricing page",
      `Only ${feedbucket.plans.pro.seats} members on Pro`,
      "Console logs start on Business",
      "No free plan and no self-hosted option",
    ],
    competitorStillWins:
      "session replay is a requirement in your QA workflow, or reporters rely on a browser extension.",
    verdict:
      "Every integration at the entry price, as long as replay is not needed.",
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Best for a free start with surveys",
    bestFor:
      "Small product teams who want to start free, then add NPS or CSAT surveys and a feature portal.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan, surveys, and replay at a lower price",
    summary: `Visual feedback, NPS and CSAT surveys and a feature portal in one product. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats, with MCP connectors. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats and ${userback.plans.business.projects} sites, adds session replay, console logs, network requests and two-way Jira and ClickUp sync.`,
    pros: [
      "A free plan for 2 seats and 2 sites, with no expiry",
      `Session replay and Jira for ${userback.plans.business.seats} seats at ${formatPrice(userback.plans.business)}/mo, against ${formatPrice(markerIoTeam)} on Marker.io ${markerIoTeam.name}`,
      "NPS and CSAT surveys and a feature portal built in",
      "Unlimited reporters on every plan",
    ],
    cons: [
      "The free plan shows feedback for 7 days only",
      "Replay, console logs, network requests and Jira all wait for Business",
      "Sites are capped on every plan below Enterprise",
      "No self-hosted option",
    ],
    competitorStillWins: `you run more than ${userback.plans.business.projects} sites: Marker.io ${markerIoTeam.name} covers ${markerIoTeam.projects}.`,
    verdict:
      "A reasonable free start, with the technical context held back for Business.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "jam",
    name: "Jam",
    tag: "Best for internal bug recording",
    bestFor:
      "Development teams who record bugs for each other and want logs and Jira without a client-facing widget.",
    startingPrice: `Free, then ${formatPrice(jam.plans.team)}/creator/mo`,
    freePlan: { type: "yes", note: "30 Jams a month" },
    trial: "14 days on Team",
    selfHosted: false,
    edge: "Console logs, network logs and Jira on a free plan",
    summary: `A screen recorder for bugs, run from a browser extension or the Mac app, not a widget placed on a client site. The free plan covers 30 Jams a month, with recordings up to 5 minutes and 5 creators. Team is ${formatPrice(jam.plans.team)} per creator a month, billed yearly, with unlimited Jams and unlimited viewers.`,
    pros: [
      "Console and network logs in each recording, from the free plan",
      "Jira, Linear and MCP from the free plan",
      "Nothing to install on the website",
    ],
    cons: [
      "A recorder, not a widget clients open on the site",
      "Free stops at 30 Jams and 5 Recording Links a month",
      "Team is priced per creator, billed yearly",
      "No self-hosted option",
    ],
    competitorStillWins:
      "clients have to leave feedback directly on the live site.",
    verdict:
      "The right tool for internal bug reports, the wrong shape for client review.",
  },
  {
    id: "gleap",
    name: "Gleap",
    tag: "Best for support and feedback together",
    bestFor:
      "Product teams who want bug reports beside live chat, surveys, a roadmap and mobile SDKs.",
    startingPrice: `${formatPrice(gleap.plans.hobby)}/mo, ${gleap.plans.hobby.seats} seat`,
    freePlan: { type: "no" },
    trial: "7 days, card required",
    selfHosted: false,
    edge: "Unlimited seats from Team, live chat and mobile SDKs",
    summary: `A support widget that also captures bugs: live chat, an AI agent, surveys, a roadmap and mobile SDKs. ${gleap.plans.hobby.name} is ${formatPrice(gleap.plans.hobby)} a month (${yearly(gleap.plans.hobby)} billed yearly) for ${gleap.plans.hobby.seats} seat and ${gleap.plans.hobby.projects} project, without integrations. ${gleap.plans.team.name}, at ${formatPrice(gleap.plans.team)} (${yearly(gleap.plans.team)} billed yearly) for unlimited seats and projects, adds session replay, Jira, Linear and GitHub. AI is billed apart, about ${formatPrice(gleap.otherPrices.aiConversation)} per conversation.`,
    pros: [
      "Unlimited seats and projects from Team",
      "Live chat, surveys and a roadmap in the same widget",
      "iOS, Android, Flutter and React Native SDKs",
    ],
    cons: [
      `No integrations or replay below ${gleap.plans.team.name}, at ${formatPrice(gleap.plans.team)}/mo`,
      "No free plan, and the 7-day trial asks for a card",
      "AI conversations are a variable cost to budget for",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want website feedback only, with tracker integrations on the entry plan.",
    verdict: "Broad coverage, priced for product teams who will use all of it.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap" },
  },
  {
    id: "ruttl",
    name: "Ruttl",
    tag: "Best for live CSS edits",
    bestFor:
      "Designers who comment on pages, PDFs, images and video, and adjust the CSS themselves.",
    startingPrice: `Free, then ${formatPrice(ruttl.plans.pro)}/user/mo`,
    freePlan: { type: "yes", note: "1 project, 5 pages" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan, live CSS editing and video review",
    summary: `A visual review tool where designers change CSS on the live page and hand the result to a developer. Basic is free for 1 project and 5 pages. Pro is ${formatPrice(ruttl.plans.pro)} per user a month with unlimited projects, so one or two reviewers pay less than on Marker.io ${markerIoStarter.name}.`,
    pros: [
      "Live CSS editing on the page under review",
      "PDFs, images and video in the same tool",
      "A free plan to start, with no expiry",
    ],
    cons: [
      "No console logs, network requests or session replay",
      "Jira and Trello sync one way, with no GitHub or Linear",
      `Priced per user: ${RUTTL_TEAM_SIZE} people cost ${ruttlTeamMonthly}/mo`,
      "No self-hosted option",
    ],
    competitorStillWins:
      "your developers need logs or a replay attached to the report.",
    verdict:
      "Useful for design review rounds, light on the context developers need.",
    vsLink: { href: "/vs/ruttl", label: "FasterFixes vs Ruttl" },
  },
  {
    id: "markup-io",
    name: "Markup.io",
    tag: "Best for file review",
    bestFor:
      "Creative teams whose review work is mostly files, and who want one price for unlimited users.",
    startingPrice: `${formatPrice(markupIo.plans.pro)}/mo flat`,
    freePlan: { type: "no" },
    trial: "14 days",
    selfHosted: false,
    edge: "A flat price for unlimited users, 30+ file types",
    summary: `A flat-rate annotation tool for websites, PDFs, images and videos. Pro starts at ${formatPrice(markupIo.plans.pro)} a month for 50 MarkUps and unlimited users. Websites load through a URL proxy rather than a script on the site, so there is nothing to install and no developer context to collect.`,
    pros: [
      `Unlimited users for ${formatPrice(markupIo.plans.pro)}/mo flat`,
      "30+ file types in one workspace",
      "No script to install: websites load through a URL proxy",
    ],
    cons: [
      "No console logs, network requests or session replay",
      "Pro includes 50 MarkUps",
      "No free plan, only a 14-day trial",
      "No self-hosted option",
    ],
    competitorStillWins:
      "the feedback is about live websites and has to reach a tracker with technical context.",
    verdict:
      "A flat rate for file review, with the least developer context on this list.",
    vsLink: { href: "/vs/markup-io", label: "FasterFixes vs Markup.io" },
  },
];

export const markerIoAlternativePicks: AlternativePick[] = [
  {
    need: "You want to self-host, or pay one flat price",
    toolId: "fasterfixes",
    reason: `Open source and $0 on your own server, or $${proPrice}/mo flat for ${proSeats} members.`,
  },
  {
    need: "Many clients, many projects",
    toolId: "bugherd",
    reason: "Unlimited projects and client users on every plan.",
  },
  {
    need: "Two-way Jira sync from the first plan",
    toolId: "usersnap",
    reason: "Jira, Linear, Asana and Azure DevOps sync on every plan.",
  },
  {
    need: "Every integration, without a higher tier",
    toolId: "feedbucket",
    reason: "Jira, Linear, GitHub, Asana and ClickUp from Pro.",
  },
  {
    need: "A free plan with surveys",
    toolId: "userback",
    reason: "Free for 2 seats, with NPS and CSAT surveys in the product.",
  },
  {
    need: "Your team records bugs itself",
    toolId: "jam",
    reason: "A free recorder with console and network logs, Jira and Linear.",
  },
  {
    need: "Live chat and mobile SDKs matter too",
    toolId: "gleap",
    reason: "Support, surveys and a roadmap around the bug reports.",
  },
  {
    need: "Designers edit the CSS themselves",
    toolId: "ruttl",
    reason: "Live CSS editing, plus PDF, image and video review.",
  },
  {
    need: "You review files more than websites",
    toolId: "markup-io",
    reason: "30+ file types and unlimited users for a flat price.",
  },
];
