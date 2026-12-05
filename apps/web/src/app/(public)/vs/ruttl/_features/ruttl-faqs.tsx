import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { VsFaqAnswer, type VsFaqItem } from "../../_features/vs-faq-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

const { pro } = COMPETITOR_PRICES.ruttl.plans;
const teamSize = 5;
const ruttlPerUser = formatPublishedPrice(pro, "/user/month");
const ruttlTeamMonthly = formatAmount(pro.amount * teamSize, pro.currency);
const ruttlTeamYearly = formatAmount(pro.amount * teamSize * 12, pro.currency);
const freePlanSummary = `${freePlan.projects} project, up to ${freePlan.feedbacks} feedback items, ${freePlan.seats} team member`;

type DocLinkProps = {
  href: Route;
  children: ReactNode;
};

function DocLink({ href, children }: DocLinkProps) {
  return <Link href={href}>{children}</Link>;
}

// The /alternatives/ruttl FAQ answers the "which tool" questions: the two
// FAQs share no question.
export const ruttlFaqs: VsFaqItem[] = [
  {
    question: "Does Ruttl have a free plan?",
    answer: `Yes. Basic is free with 1 project, 5 pages, 10 comments and 1 GB of storage. FasterFixes is free to self-host with no limit, and its hosted Free plan covers ${freePlanSummary}.`,
  },
  {
    question: "Does Ruttl need a Chrome extension?",
    answer:
      "Not for a public website: you paste the URL into a Ruttl project and comment without installing anything. Ruttl recommends its extension for password-protected pages and uses it for app review. FasterFixes installs with a script tag or a framework package and never asks a reviewer for an extension.",
  },
  {
    question: "Is FasterFixes open source?",
    answer:
      "Yes. The application is licensed under AGPL-3.0 and the widget packages under MIT. You can read the code, self-host it and modify it. Ruttl is proprietary and cloud-only.",
  },
  {
    question: "How much do five people cost on Ruttl versus FasterFixes?",
    answer: `Ruttl ${pro.name} is ${ruttlPerUser}, so ${teamSize} people cost ${ruttlTeamMonthly}/month, or ${ruttlTeamYearly}/year. FasterFixes hosted Pro is $${proPrice}/month flat for up to ${proPlan.seats} members, and self-hosting is $0.`,
  },
  {
    question: "Can I self-host FasterFixes?",
    answer:
      "Yes. The stack is Next.js, Postgres, Inngest, and R2 or S3-compatible storage. Deploy it on your own infrastructure and run it without a FasterFixes hosted account.",
    content: (
      <VsFaqAnswer>
        Yes. The stack is Next.js, Postgres, Inngest, and R2 or S3-compatible
        storage. Deploy it on your own infrastructure and run it without a
        FasterFixes hosted account. Full instructions in the{" "}
        <DocLink href={"/docs/self-hosting" as Route}>
          self-hosting guide
        </DocLink>
        .
      </VsFaqAnswer>
    ),
  },
  {
    question: "Can Claude Code or Cursor read my Ruttl feedback?",
    answer:
      "Not from Ruttl, which documents no MCP server. @fasterfixes/mcp exposes your open feedback to Claude Code, Cursor, Codex, or any MCP-compatible agent: the agent lists unresolved items, reads the URL, DOM selector, component path, browser and viewport, applies a fix, and marks the item resolved.",
    content: (
      <VsFaqAnswer>
        Not from Ruttl, which documents no MCP server. @fasterfixes/mcp exposes
        your open feedback to Claude Code, Cursor, Codex, or any MCP-compatible
        agent: the agent lists unresolved items, reads the URL, DOM selector,
        component path, browser and viewport, applies a fix, and marks the item
        resolved. See{" "}
        <DocLink href={"/docs/mcp/setup" as Route}>MCP setup</DocLink>.
      </VsFaqAnswer>
    ),
  },
  {
    question: "Does FasterFixes support live CSS editing like Ruttl?",
    answer:
      "No. Ruttl lets a reviewer change CSS on the live page and copy the edited rule, and FasterFixes has no equivalent. What FasterFixes adds instead is the technical context around each report: DOM selector, component tree, console logs, network requests and a replay of the last minute.",
  },
  {
    question: "Does FasterFixes sync with GitHub, Linear, Jira and Trello?",
    answer:
      "Yes, all four, in both directions. Each feedback item becomes an issue or a card with its screenshot and context, and resolving it on one side resolves it on the other. Ruttl pushes Jira and Trello tickets one way and lists no GitHub or Linear integration.",
    content: (
      <VsFaqAnswer>
        Yes, all four, in both directions. Each feedback item becomes an issue
        or a card with its screenshot and context, and resolving it on one side
        resolves it on the other. Ruttl pushes Jira and Trello tickets one way
        and lists no GitHub or Linear integration. See the{" "}
        <DocLink href={"/docs/integrations/github" as Route}>
          integration docs
        </DocLink>
        .
      </VsFaqAnswer>
    ),
  },
];
