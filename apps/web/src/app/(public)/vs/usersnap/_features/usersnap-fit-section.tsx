import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { VsFitSection } from "../../_features/vs-fit-section";

const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];
const { growth, professional } = COMPETITOR_PRICES.usersnap.plans;

const usersnapFitPoints = [
  "You run in-app surveys with targeting and logic, included from Starter.",
  `You want a public roadmap with idea voting, from ${professional.name}, or AI topic and sentiment analysis.`,
  "You need 50+ integrations rather than four trackers, Slack and webhooks.",
  "Reviewers comment on sites you cannot add a script to: Usersnap has a browser extension on every plan.",
  "You need SSO, on Enterprise, or your own branding on widgets, emails and boards.",
];

const fasterFixesFitPoints = [
  "You want an open-source tool you can self-host for data control or compliance.",
  `You run more than ${growth.projects} client projects: Agency is $${agencyPrice}/month with no limit on members or projects.`,
  "Your developers need the DOM selector, component path, console and network logs behind each report, plus a replay of the minute before it.",
  "You want Claude Code, Cursor or Codex to fix feedback over MCP, not only analyze it.",
  "You work in GitHub, Linear, Jira or Trello and want status to sync both ways.",
];

export function UsersnapFitSection() {
  return (
    <VsFitSection
      competitorName="Usersnap"
      intro="Usersnap suits product teams that collect end-user feedback through surveys, a public roadmap and AI analysis. FasterFixes suits developer teams that fix client sites themselves and want each report to arrive ready to act on."
      competitorPoints={usersnapFitPoints}
      fasterFixesPoints={fasterFixesFitPoints}
      alternativesHref="/alternatives/usersnap"
      alternativesPage="compares nine tools on price, free plan and self-hosting."
    />
  );
}
