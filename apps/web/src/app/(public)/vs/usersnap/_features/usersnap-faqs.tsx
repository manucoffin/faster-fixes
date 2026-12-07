import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { VsFaqAnswer, type VsFaqItem } from "../../_features/vs-faq-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

const { starter, growth, professional, premium } =
  COMPETITOR_PRICES.usersnap.plans;
const starterYearly = formatAmount(
  starter.billedYearlyAmount,
  starter.currency,
);

type DocLinkProps = {
  href: Route;
  children: ReactNode;
};

function DocLink({ href, children }: DocLinkProps) {
  return <Link href={href}>{children}</Link>;
}

// The /alternatives/usersnap FAQ answers the "which tool" questions: the two
// FAQs share no question.
export const usersnapFaqs: VsFaqItem[] = [
  {
    question: "Usersnap vs FasterFixes: which is better?",
    answer: `It depends on the job. Usersnap is a product feedback platform: surveys, a public roadmap, idea voting and 50+ integrations, none of which FasterFixes has. FasterFixes is an open-source tool for developers fixing sites, $${proPrice} a month flat or $0 self-hosted, with the DOM selector, console logs and a replay on every plan.`,
  },
  {
    question: "How much does Usersnap cost?",
    answer: `${starter.name} is ${formatPrice(starter)} a month for ${starter.seats} seats and ${starter.projects} projects, or ${starterYearly} billed yearly. ${growth.name} is ${formatPrice(growth)} for unlimited seats and ${growth.projects} projects, ${professional.name} ${formatPrice(professional)} for ${professional.projects} projects, ${premium.name} ${formatPrice(premium)} for ${premium.projects}, and Enterprise is quoted on request. From ${growth.name}, the price rises with projects, not people.`,
  },
  {
    question: "Does Usersnap have a free plan?",
    answer: `No. Usersnap has a free trial without a card, and a free month of Premium once you set up 2 channels and collect 20 pieces of feedback. FasterFixes has a free hosted plan with ${freePlan.projects} project, ${freePlan.feedbacks} feedback items and ${freePlan.seats} member, with no time limit.`,
  },
  {
    question: "Is FasterFixes an open-source alternative to Usersnap?",
    answer: `Yes. The dashboard is licensed under AGPL-3.0 and the widget under MIT, and self-hosting costs $0 for any team size, on Next.js, Postgres, Inngest, and R2 or S3-compatible storage. Hosted plans run from $0 to $${agencyPrice} a month. Usersnap is proprietary and cloud-only.`,
    content: (
      <VsFaqAnswer>
        Yes. The dashboard is licensed under AGPL-3.0 and the widget under MIT,
        and self-hosting costs $0 for any team size, on Next.js, Postgres,
        Inngest, and R2 or S3-compatible storage. Hosted plans run from $0 to $
        {agencyPrice} a month. Usersnap is proprietary and cloud-only. See the{" "}
        <DocLink href={"/docs/self-hosting" as Route}>
          self-hosting guide
        </DocLink>
        .
      </VsFaqAnswer>
    ),
  },
  {
    question: "What does Usersnap do that FasterFixes does not?",
    answer: `In-app surveys with targeting and logic on every plan, a public roadmap and idea voting from ${professional.name}, a browser extension, AI analysis of your feedback, 50+ integrations, and SSO on Enterprise. If those are central to your process, Usersnap is the better fit.`,
  },
  {
    question: "Do reviewers need an account or a browser extension?",
    answer:
      "Not with FasterFixes. A reviewer clicks the widget on your site and writes a comment, with nothing to sign up for or install. You add the widget with one script tag on any site, or with packages for React, Vue, Angular and Svelte. Usersnap loads from a JavaScript snippet or its browser extension, which also covers sites you cannot edit.",
    content: (
      <VsFaqAnswer>
        Not with FasterFixes. A reviewer clicks the widget on your site and
        writes a comment, with nothing to sign up for or install. You add the
        widget with one{" "}
        <DocLink href={"/docs/widget/install/script-embed" as Route}>
          script tag
        </DocLink>{" "}
        on any site, or with packages for{" "}
        <DocLink href={"/docs/widget/install/react" as Route}>React</DocLink>,
        Vue, Angular and Svelte. Usersnap loads from a JavaScript snippet or its
        browser extension, which also covers sites you cannot edit.
      </VsFaqAnswer>
    ),
  },
  {
    question: "Can Claude Code or Cursor read and fix the feedback?",
    answer:
      "Yes. With @fasterfixes/mcp, Claude Code, Cursor or Codex list open feedback, read its context (URL, DOM selector, React component path, console and network logs), fix the code and set the Status. Usersnap ships an MCP server on every plan too, but it searches feedback and manages opportunities: it cannot edit a feedback item.",
    content: (
      <VsFaqAnswer>
        Yes. With @fasterfixes/mcp, Claude Code, Cursor or Codex list open
        feedback, read its context (URL, DOM selector, React component path,
        console and network logs), fix the code and set the Status. Usersnap
        ships an MCP server on every plan too, but it searches feedback and
        manages opportunities: it cannot edit a feedback item. See{" "}
        <DocLink href={"/docs/mcp/setup" as Route}>MCP setup</DocLink>.
      </VsFaqAnswer>
    ),
  },
  {
    question: "Can I import my Usersnap feedback into FasterFixes?",
    answer: `Yes, with your coding agent. Give it a CSV or JSON export and the create_feedbacks tool of the MCP server, which imports up to 100 items per call and keeps their original dates. Imported items count against your plan: the hosted Free plan stops at ${freePlan.feedbacks}. There is no one-click import.`,
    content: (
      <VsFaqAnswer>
        Yes, with your coding agent. Give it a CSV or JSON export and the{" "}
        <DocLink href={"/docs/mcp/tools" as Route}>
          create_feedbacks tool
        </DocLink>{" "}
        of the MCP server, which imports up to 100 items per call and keeps
        their original dates. Imported items count against your plan: the hosted
        Free plan stops at {freePlan.feedbacks}. There is no one-click import.
      </VsFaqAnswer>
    ),
  },
];
