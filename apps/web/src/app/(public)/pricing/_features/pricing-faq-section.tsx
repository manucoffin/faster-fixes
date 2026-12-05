import { GITHUB_REPO_URL } from "@/app/_constants/app";
import {
  formatDurationInMinutes,
  PLAN_LIMITS,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import type { FaqItem } from "@/app/_components/seo/faq-schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion";
import type { Route } from "next";
import Link from "next/link";
import type * as React from "react";

type RichFaqItem = FaqItem & { content?: React.ReactNode };

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];

const freeFeedbackLimit = PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const agencyPlan = PLAN_LIMITS[SubscriptionPlanName.Agency];

function narratedDuration(limits: {
  narratedRecordingMaxDurationSeconds: number;
}) {
  return formatDurationInMinutes(limits.narratedRecordingMaxDurationSeconds);
}

export const pricingFaqs: RichFaqItem[] = [
  {
    question: "Is there really a free plan?",
    answer: `Yes. The Free plan includes ${freePlan.projects} project with up to ${freeFeedbackLimit} feedback items and is not time-limited. It is designed for solo developers or anyone who wants to try FasterFixes on a real project before committing to a paid plan.`,
  },
  {
    question: "Can I upgrade or downgrade at any time?",
    answer:
      "Yes. You can upgrade directly from your dashboard. Downgrades take effect at the end of your current billing period, so you keep access to your current plan until then.",
  },
  {
    question: "What happens if I cancel?",
    answer:
      "You keep full access to your plan until the end of the current billing period. After that, your account moves to the Free plan. Your data is never deleted.",
  },
  {
    question: "Do you offer annual billing?",
    answer:
      "Yes. Annual billing saves you two months compared to paying monthly, effectively 10 months for the price of 12.",
  },
  {
    question: "Is FasterFixes open source? Can I self-host?",
    answer: `Yes. The full source code is available on GitHub (${GITHUB_REPO_URL}). You can self-host if you prefer to run it on your own infrastructure. The hosted version saves you the setup and maintenance overhead, and includes managed updates and support.`,
  },
  {
    question: "What payment methods do you accept?",
    answer:
      "We use Stripe for billing. You can pay with any major credit or debit card. All payments are processed securely through Stripe. We never store your card details.",
  },
  {
    question:
      "Do I need a paid plan for the MCP server, the tracker integrations or webhooks?",
    answer:
      "The MCP server and the REST API work on all plans, including Free. The GitHub, Linear, Jira and Trello integrations, which automatically create issues or cards from feedback, and webhooks, which notify your own endpoint when feedback changes, require a Pro or Agency plan.",
    content: (
      <>
        The MCP server and the REST API work on all plans, including Free. The
        GitHub, Linear, Jira and{" "}
        <Link
          href={"/integrations/trello" as Route}
          className="text-foreground underline underline-offset-4"
        >
          Trello
        </Link>{" "}
        integrations, which automatically create issues or cards from feedback,
        and{" "}
        <Link
          href={"/docs/webhooks/overview" as Route}
          className="text-foreground underline underline-offset-4"
        >
          webhooks
        </Link>
        , which notify your own endpoint when feedback changes, require a Pro or
        Agency plan.
      </>
    ),
  },
  {
    question: "What counts as a feedback item?",
    answer: `Each time a client submits feedback through the widget, it counts as one feedback item. The Free plan includes up to ${freeFeedbackLimit}. Pro and Agency plans have unlimited feedback.`,
  },
  {
    question: "What counts as a narrated recording?",
    answer: `A narrated recording is a replay of the page with the reviewer's voice, started from the widget on a desktop browser. The Free plan includes ${freePlan.narratedRecordings} at a time, up to ${narratedDuration(freePlan)} each: removing one frees a place. Pro includes ${proPlan.narratedRecordings} received per month, up to ${narratedDuration(proPlan)} each, and Agency ${agencyPlan.narratedRecordings} per month, up to ${narratedDuration(agencyPlan)} each. The transcript is included on every plan.`,
  },
  {
    question: "How does team member pricing work?",
    answer:
      "There are no per-seat charges. Each plan includes a set number of team members: 1 on Free, 5 on Pro, unlimited on Agency. You only pay the flat plan price.",
  },
];

function linkifyAnswer(text: string): React.ReactNode {
  if (!text.includes(GITHUB_REPO_URL)) return text;

  const parts = text.split(GITHUB_REPO_URL);
  return (
    <>
      {parts[0]}
      <a
        href={GITHUB_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-foreground underline underline-offset-4"
      >
        {GITHUB_REPO_URL}
      </a>
      {parts[1]}
    </>
  );
}

export function PricingFaqSection() {
  return (
    <section className="w-full py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold md:text-4xl">
            Frequently asked questions
          </h2>
        </div>

        <div className="mx-auto mt-12 max-w-2xl">
          <Accordion type="single" collapsible>
            {pricingFaqs.map((faq) => (
              <AccordionItem key={faq.question} value={faq.question}>
                <AccordionTrigger className="text-lg md:text-xl">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent>
                  <p className="text-lg text-muted-foreground md:text-xl">
                    {faq.content ?? linkifyAnswer(faq.answer)}
                  </p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
