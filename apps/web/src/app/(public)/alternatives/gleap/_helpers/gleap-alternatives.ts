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
const { gleap, markerIo, bugherd, userback, usersnap, jam, intercom } = PRICES;

// The figures were checked against each vendor's pricing page on this day.
export const GLEAP_ALTERNATIVES_CHECKED_ON = "December 2026";

export const gleapHobby = gleap.plans.hobby;
export const gleapTeam = gleap.plans.team;

const yearly = (plan: { billedYearlyAmount: number }) =>
  formatAmount(plan.billedYearlyAmount, "USD");

export const gleapAlternatives: AlternativeTool[] = [
  {
    id: "fasterfixes",
    name: "FasterFixes",
    tag: "Best for client websites",
    bestFor:
      "Agencies and freelancers collecting client feedback on websites, with the fix handed to a coding agent.",
    startingPrice: `$0 self-hosted, $${proPrice}/mo Pro`,
    freePlan: { type: "yes", note: "Hosted and self-hosted" },
    trial: "Not needed: free plan",
    selfHosted: true,
    edge: "A free plan, self-hosting and no support desk on the bill",
    summary: `An open-source feedback widget, and the only tool on this list you can self-host. Clients comment on the live site with no account and no extension. Each report carries a screenshot, the URL, the DOM selector, the React component tree on React sites, console logs, network requests and a Recording of the last minute on the page. The hosted Pro plan is $${proPrice} a month for ${proSeats} members and ${proProjects} projects, Agency is $${agencyPrice} with neither limit, and the AGPL-3.0 code runs on your own server for free.`,
    pros: [
      "MCP server: Claude Code, Cursor or Codex reads the feedback, fixes it and sets its status",
      `Flat pricing: ${proSeats} people cost $${proPrice}/mo, where Gleap ${gleapTeam.name} is ${yearly(gleapTeam)}/mo billed yearly`,
      "The DOM selector, console logs, network requests and a one-minute Recording on every report, on every plan",
      "Two-way sync with GitHub, Linear, Jira and Trello",
      "Self-hosted under AGPL-3.0, widget packages under MIT",
    ],
    cons: [
      "No live chat, AI support agent, help center or mobile SDKs",
      "No surveys, product tours or public roadmap",
      `The hosted free plan stops at ${free.feedbacks} feedback items, and tracker sync starts on Pro`,
    ],
    competitorStillWins:
      "you answer users in live chat, or the bugs come from a native mobile app.",
    verdict:
      "The shortest route from a client comment to a merged fix, without paying for a support desk.",
    vsLink: { href: "/vs/gleap", label: "FasterFixes vs Gleap, in detail" },
    highlight: true,
  },
  {
    id: "marker-io",
    name: "Marker.io",
    tag: "Best for Jira and Linear teams",
    bestFor:
      "QA and agency teams whose work already lives in Jira or Linear, with clients reporting for free.",
    startingPrice: `${formatPrice(markerIo.plans.starter)}/mo, ${markerIo.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "15 days, no card",
    selfHosted: false,
    edge: "Unlimited reporters and the deepest tracker sync",
    summary: `A mature website feedback tool that turns a click on a live page into a complete issue in your tracker. Starter is ${formatPrice(markerIo.plans.starter)} a month (${yearly(markerIo.plans.starter)} billed yearly) for ${markerIo.plans.starter.seats} members, with GitHub and Linear. Team, at ${formatPrice(markerIo.plans.team)} a month (${yearly(markerIo.plans.team)} billed yearly) for ${markerIo.plans.team.seats} members, adds Jira, session replay, console logs and network requests.`,
    pros: [
      "Unlimited reporters on every plan, so clients need no paid seat",
      "Two-way sync with Jira, Linear, GitHub, GitLab, Asana and ClickUp",
      "Session replay, console logs and network requests on Team",
      "MCP server on all plans",
    ],
    cons: [
      "No free plan, only a 15-day trial",
      `Jira, replay and console logs need Team, at ${formatPrice(markerIo.plans.team)}/mo`,
      "No live chat or mobile SDKs: the product is website only",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you also run support conversations, or need bug reports from a mobile app.",
    verdict:
      "The safest pick when the tracker workflow matters more than a flat price.",
    vsLink: { href: "/vs/marker-io", label: "FasterFixes vs Marker.io" },
  },
  {
    id: "bugherd",
    name: "BugHerd",
    tag: "Best for agency client review",
    bestFor:
      "Agencies and freelancers whose clients review staging sites and would rather follow a board than a ticket queue.",
    startingPrice: `${formatPrice(bugherd.plans.standard)}/mo, ${bugherd.plans.standard.seats} members`,
    freePlan: { type: "no" },
    trial: "Free trial",
    selfHosted: false,
    edge: "Unlimited client users and a Kanban board on every plan",
    summary: `Clients pin a comment on the live page and it becomes a card on BugHerd's own Kanban board. ${bugherd.plans.standard.name} is ${formatPrice(bugherd.plans.standard)} a month (${yearly(bugherd.plans.standard)} billed yearly) for ${bugherd.plans.standard.seats} members, ${bugherd.plans.studio.name} ${formatPrice(bugherd.plans.studio)} for ${bugherd.plans.studio.seats} and ${bugherd.plans.premium.name} ${formatPrice(bugherd.plans.premium)} for ${bugherd.plans.premium.seats}. Session replay, console logs, Jira and Linear wait for ${bugherd.plans.premium.name}.`,
    pros: [
      "Unlimited projects and client users on every plan",
      "A Kanban board clients follow without training",
      "Comments on websites, Figma designs, PDFs and images",
      "MCP server from Standard",
    ],
    cons: [
      `Session replay and console logs start on ${bugherd.plans.premium.name}, at ${formatPrice(bugherd.plans.premium)}/mo`,
      `Jira and Linear also wait for ${bugherd.plans.premium.name}`,
      "No live chat or in-app support",
    ],
    competitorStillWins:
      "your users report bugs inside a product you support, rather than clients reviewing a site.",
    verdict:
      "The board clients actually open, for review cycles where file proofing matters more than debug context.",
    vsLink: { href: "/vs/bugherd", label: "FasterFixes vs BugHerd" },
  },
  {
    id: "userback",
    name: "Userback",
    tag: "Closest to Gleap's feedback side",
    bestFor:
      "Product teams who want visual feedback, session replay, NPS and a feature portal without a support desk.",
    startingPrice: `Free, then ${formatPrice(userback.plans.team)}/mo Team`,
    freePlan: { type: "yes", note: "2 seats, 7-day history" },
    trial: "Free plan instead",
    selfHosted: false,
    edge: "A free plan, surveys and a feature portal, with no AI bill",
    summary: `The nearest match to the feedback half of Gleap: screen annotation, video feedback, NPS and CSAT surveys and a feature portal. Team is ${formatPrice(userback.plans.team)} a month (${yearly(userback.plans.team)} billed yearly) for ${userback.plans.team.seats} seats, with MCP connectors. Business, at ${formatPrice(userback.plans.business)} a month (${yearly(userback.plans.business)} billed yearly) for ${userback.plans.business.seats} seats, adds session replay, console logs, network requests and two-way Jira sync.`,
    pros: [
      "A free plan for 2 seats and 2 sites, with no expiry",
      "NPS and CSAT surveys and a feature portal built in",
      "Session replay on Business",
      "MCP connectors from Team",
    ],
    cons: [
      "The free plan shows feedback for 7 days only",
      `Replay, console and network logs start on Business, at ${formatPrice(userback.plans.business)}/mo`,
      "No native live chat: Intercom and Zendesk are integrations",
      "No self-hosted option",
    ],
    competitorStillWins:
      "you want live chat, an AI support agent and bug reports in one widget.",
    verdict:
      "Gleap's feedback tools without the support desk, as long as replay can wait for Business.",
    vsLink: { href: "/vs/userback", label: "FasterFixes vs Userback" },
  },
  {
    id: "usersnap",
    name: "Usersnap",
    tag: "Best for surveys and roadmaps",
    bestFor:
      "SaaS product teams who combine feedback, in-app surveys and a public roadmap.",
    startingPrice: `${formatPublishedPrice(usersnap.plans.starter, "/mo")}, ${usersnap.plans.starter.seats} seats`,
    freePlan: { type: "no" },
    trial: "Free trial, no card",
    selfHosted: false,
    edge: "Surveys, a roadmap and a browser extension, with no AI usage to budget",
    summary: `A feedback suite: in-app surveys, a public roadmap with voting, AI analysis and a bug reporter. ${usersnap.plans.starter.name} is ${formatPublishedPrice(usersnap.plans.starter)} a month for ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects. ${usersnap.plans.growth.name}, at ${formatPublishedPrice(usersnap.plans.growth)}, lifts the seat limit for ${usersnap.plans.growth.projects} projects.`,
    pros: [
      `Unlimited seats from ${usersnap.plans.growth.name}`,
      "In-app surveys and a public roadmap with voting",
      "A browser extension for pages without the widget",
      "MCP connector on every plan",
    ],
    cons: [
      `${usersnap.plans.starter.name} stops at ${usersnap.plans.starter.seats} seats and ${usersnap.plans.starter.projects} projects`,
      "No session replay on its pricing page",
      "No live chat",
      "No self-hosted option",
    ],
    competitorStillWins:
      "support conversations and bug reports should land in the same inbox.",
    verdict: "For teams who run a feedback programme, not a support desk.",
    vsLink: { href: "/vs/usersnap", label: "FasterFixes vs Usersnap" },
  },
  {
    id: "jam",
    name: "Jam",
    tag: "Best for internal bug recording",
    bestFor:
      "Developers and QA who record one bug at a time and send it to the tracker or a coding agent.",
    startingPrice: `Free, then ${formatPrice(jam.plans.team)}/creator/mo`,
    freePlan: { type: "yes", note: "30 Jams a month" },
    trial: "14 days on Team",
    selfHosted: false,
    edge: "A free plan with MCP, priced per creator rather than per support seat",
    summary: `A screen recorder for bugs, feedback and ideas, run from a browser extension or the Mac app. Each recording carries the technical context a developer or an AI agent needs. Free covers 30 Jams a month, with recordings up to 5 minutes. Team is ${formatPrice(jam.plans.team)} per creator a month, billed yearly, with unlimited Jams and unlimited viewers.`,
    pros: [
      "A free plan with MCP debugging included",
      "Console logs, network requests and device details in each recording",
      "Jira and Linear from the free plan",
    ],
    cons: [
      "A recorder, not a widget your clients or users open on the site",
      "Team is priced per creator, billed yearly",
      "Free stops at 5 Recording Links a month",
      "No self-hosted option",
    ],
    competitorStillWins:
      "end users or clients have to report bugs from inside the product.",
    verdict: "Record and send for the team itself, not a channel for clients.",
  },
  {
    id: "luciq",
    name: "Luciq (formerly Instabug)",
    tag: "Best for native mobile apps",
    bestFor:
      "Teams whose bug reports come from native iOS and Android apps rather than websites.",
    startingPrice: "Not published, priced on DAU and seats",
    freePlan: { type: "no" },
    trial: "Demo and limited POC",
    selfHosted: false,
    edge: "Mobile observability with every session captured",
    summary:
      "Instabug renamed itself Luciq and now sells agentic mobile observability. One SDK covers iOS, Android, React Native and Flutter, and captures every session with no sampling. Autopilot picks up a prioritized issue, writes the fix and opens a pull request. Pricing is quoted on daily active users and seats, after a demo.",
    pros: [
      "One SDK for iOS, Android, React Native and Flutter",
      "Every session captured, with no sampling",
      "Autopilot writes the fix and opens the pull request",
    ],
    cons: [
      "No published price to budget from",
      "Mobile only: no feedback on websites",
      "No self-serve trial",
    ],
    competitorStillWins:
      "you need one widget for the website, the app and live chat.",
    verdict:
      "Pick it when the product is a native app. For websites, it replaces nothing on this list.",
  },
  {
    id: "intercom",
    name: "Intercom",
    tag: "Best for support teams",
    bestFor:
      "Support teams whose main job is live chat, a shared inbox and a help center.",
    startingPrice: `${formatPrice(intercom.otherPrices.essentialNewCustomer)}/seat/mo for new customers`,
    freePlan: { type: "no" },
    trial: "14 days, no card",
    selfHosted: false,
    edge: "The support desk Gleap grew into, at a larger scale",
    summary: `A customer service platform: Messenger live chat, a shared inbox, ticketing, a help center and the Fin AI agent. ${intercom.plans.essential.name} is ${formatPrice(intercom.plans.essential)} per seat a month billed yearly, ${formatPrice(intercom.otherPrices.essentialNewCustomer)} for new customers, and ${intercom.plans.advanced.name} ${formatPrice(intercom.plans.advanced)}. Fin is billed ${formatPrice(intercom.otherPrices.finPerOutcome)} per outcome on top.`,
    pros: [
      "Live chat, inbox, ticketing and help center in one system",
      "Fin is billed per outcome, not per conversation",
      "A 14-day trial with no card",
      "Messenger works in web and mobile apps",
    ],
    cons: [
      "Priced per seat, plus Fin usage",
      "No visual annotation on a live website",
      "No session replay or developer context on reports",
      "No self-hosted option",
    ],
    competitorStillWins:
      "the same widget has to collect visual bug reports with console logs.",
    verdict:
      "The pick when support is the job. Pair it with a feedback widget for bugs.",
  },
];

export const gleapAlternativePicks: AlternativePick[] = [
  {
    need: "Clients report bugs on websites you build",
    toolId: "fasterfixes",
    reason:
      "No account for the client, and every report carries the DOM selector, logs and a replay.",
  },
  {
    need: "A coding agent should fix the feedback",
    toolId: "fasterfixes",
    reason:
      "The MCP server lets Claude Code, Cursor or Codex read a report and set its status.",
  },
  {
    need: "Jira or Linear is the source of truth",
    toolId: "marker-io",
    reason: "Two-way sync, unlimited reporters, and replay on Team.",
  },
  {
    need: "Clients want a board they can follow",
    toolId: "bugherd",
    reason: "A Kanban board with unlimited client users on every plan.",
  },
  {
    need: "Surveys and a feature portal, without a support desk",
    toolId: "userback",
    reason: "NPS and CSAT surveys beside visual feedback, with a free plan.",
  },
  {
    need: "You run surveys and a public roadmap",
    toolId: "usersnap",
    reason: "Surveys, a roadmap with voting and unlimited seats from Growth.",
  },
  {
    need: "Your team records bugs itself",
    toolId: "jam",
    reason: "A recorder with console and network context, free to start.",
  },
  {
    need: "The bugs come from a native mobile app",
    toolId: "luciq",
    reason: "One SDK for iOS, Android, React Native and Flutter.",
  },
  {
    need: "Live chat and a help center are the main job",
    toolId: "intercom",
    reason:
      "A full support desk, or stay on Gleap if bug reports belong there too.",
  },
];
