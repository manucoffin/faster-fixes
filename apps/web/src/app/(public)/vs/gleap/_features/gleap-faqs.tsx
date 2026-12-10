import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatAmount } from "@/app/(public)/_helpers/format-competitor-price";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { VsFaqAnswer, type VsFaqItem } from "../../_features/vs-faq-section";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

const { plans, otherPrices } = COMPETITOR_PRICES.gleap;
const { hobby, team, pro, enterprise } = plans;
const usd = (amount: number) => formatAmount(amount, "USD");

type DocLinkProps = {
  href: Route;
  children: ReactNode;
};

function DocLink({ href, children }: DocLinkProps) {
  return <Link href={href}>{children}</Link>;
}

const betterAnswer = `It depends on the job. Gleap is better for support inside your own product: live chat, the Kai AI agent, a help center and mobile SDKs, none of which FasterFixes has. FasterFixes is better for client website review: no account for the client, $${proPrice} a month flat or $0 self-hosted, and each report handed to your own coding agent.`;
const costAnswer = `Billed yearly, ${hobby.name} is ${usd(hobby.billedYearlyAmount)} a month for ${hobby.seats} seat and ${hobby.projects} project, ${team.name} is ${usd(team.billedYearlyAmount)} with unlimited seats, ${pro.name} is ${usd(pro.billedYearlyAmount)}, and ${enterprise.name} starts at ${usd(enterprise.billedYearlyAmount)}. Billed monthly, ${hobby.name} is ${usd(hobby.amount)} and ${team.name} ${usd(team.amount)}. Kai is billed on top from a prepaid AI balance, at about ${usd(otherPrices.aiConversation.amount)} per conversation.`;
const freeAnswer = `No. Gleap has a 7-day free trial with ${usd(otherPrices.trialAiCredit.amount)} of AI credit, and asks for a card at signup. FasterFixes has a free hosted plan with ${freePlan.projects} project, ${freePlan.feedbacks} feedback items and ${freePlan.seats} member, with no time limit, and self-hosting costs $0.`;
const gleapOnlyAnswer = `Live chat and a shared inbox, Kai as an AI support agent, a help center, surveys and product tours, a public roadmap, mobile SDKs, and Kai Code, which opens pull requests from ${team.name}. FasterFixes covers one job: bug reports on websites, with a replay, console and network logs, two-way tracker sync and an MCP server for your own agent.`;
const chatAnswer =
  "No. FasterFixes is web only: a script tag for any website, plus packages for React, Vue, Angular and Svelte. It has no live chat, no ticketing inbox and no mobile SDKs. If support inside a native app is the job, Gleap covers it.";
const selfHostAnswer = `Yes. The dashboard is licensed under AGPL-3.0 and the widget under MIT, and self-hosting costs $0 for any team size, on Next.js, Postgres, Inngest and R2 or S3. Hosted plans run from $0 to $${agencyPrice} a month, with Pro at $${proPrice} for ${proPlan.seats} members. Gleap is cloud only.`;
const alternativesAnswer =
  "Our Gleap alternatives page ranks eight tools, from website feedback widgets to a support desk and a mobile-only tool, on price, free plan, live chat, session replay and MCP.";

export const gleapFaqs: VsFaqItem[] = [
  {
    question: "Gleap vs FasterFixes: which is better?",
    answer: betterAnswer,
  },
  {
    question: "How much does Gleap cost?",
    answer: costAnswer,
  },
  {
    question: "Does Gleap have a free plan?",
    answer: freeAnswer,
    content: (
      <VsFaqAnswer>
        {freeAnswer} See <DocLink href={"/pricing" as Route}>pricing</DocLink>.
      </VsFaqAnswer>
    ),
  },
  {
    question: "What does Gleap do that FasterFixes does not?",
    answer: gleapOnlyAnswer,
  },
  {
    question: "Does FasterFixes have live chat or mobile SDKs?",
    answer: chatAnswer,
  },
  {
    question: "Can I self-host FasterFixes?",
    answer: selfHostAnswer,
    content: (
      <VsFaqAnswer>
        {selfHostAnswer} See the{" "}
        <DocLink href={"/docs/self-hosting" as Route}>
          self-hosting guide
        </DocLink>
        .
      </VsFaqAnswer>
    ),
  },
  {
    question: "Looking for other Gleap alternatives?",
    answer: alternativesAnswer,
    content: (
      <VsFaqAnswer>
        Our{" "}
        <DocLink href={"/alternatives/gleap" as Route}>
          Gleap alternatives
        </DocLink>{" "}
        page ranks eight tools, from website feedback widgets to a support desk
        and a mobile-only tool, on price, free plan, live chat, session replay
        and MCP.
      </VsFaqAnswer>
    ),
  },
];
