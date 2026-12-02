import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import type { FaqItem } from "@/app/_components/seo/faq-schema";
import { FaqDisclosureList } from "../../_features/faq-disclosure-list";
import {
  markupIoPriceRise,
  markupIoPro,
  markupIoProBefore2025,
} from "../_helpers/markup-io-prices";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

// List questions ("Is there a free Markup.io alternative?") belong to
// /alternatives/markup-io: the two FAQs share no question.
export const markupIoFaqs: FaqItem[] = [
  {
    question: "How much does FasterFixes cost compared to Markup.io?",
    answer: `Markup.io starts at ${markupIoPro} a month for 50 MarkUps, with no free plan. FasterFixes is free to self-host with no member limits, and the hosted Pro plan is $${proPrice} a month flat for up to ${proPlan.seats} members. The dashboard is AGPL-3.0 and the widget is MIT.`,
  },
  {
    question: "Why did Markup.io raise its prices?",
    answer: `In January 2025 Markup.io raised Pro from ${markupIoProBefore2025} to ${markupIoPro} per month, a ${markupIoPriceRise}% increase, and removed the free plan entirely. Customers reported price changes of up to 280% on existing accounts and deletion notices for non-payment.`,
  },
  {
    question: "Can I migrate from Markup.io?",
    answer:
      "Yes, and there is nothing to import. Add the FasterFixes widget to the site with a script tag or the React, Vue, Angular or Svelte package, connect GitHub, Linear or Jira, and new feedback lands there. Open Markup.io threads can stay where they are until they close.",
  },
  {
    question: "Does FasterFixes work without a Chrome extension?",
    answer:
      "Yes. FasterFixes runs as an in-page widget on every device the page supports: desktop, tablet, mobile. No browser extension required, including for auth-gated, localhost, and staging URLs.",
  },
  {
    question: "Can I self-host FasterFixes instead of Markup.io?",
    answer:
      "Yes. Markup.io is cloud-only, and FasterFixes is the only open-source option in this category. Deploy the AGPL-3.0 dashboard and MIT widget on Vercel, Railway, a VPS, or any infrastructure you control. All feedback data stays inside your environment.",
  },
  {
    question:
      "Does FasterFixes work with AI coding agents like Claude Code or Cursor?",
    answer:
      "Yes. FasterFixes ships with a built-in MCP server. Claude Code, Cursor, and Codex can read open feedback, ask follow-up questions, and propose patches without you ever opening the dashboard.",
  },
  {
    question: "How does FasterFixes compare to Markup.io for web agencies?",
    answer:
      "Markup.io is positioned for design review across file types. FasterFixes is built for agencies shipping websites and web apps on any stack where feedback needs to reach a developer or AI agent: DOM selector and React component tree capture, structured sync to GitHub, Linear, and Jira, in-page widget on every device.",
  },
];

export function MarkupIoFaqSection() {
  return (
    <section className="w-full py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold md:text-4xl">
            Frequently asked questions
          </h2>
        </div>

        <FaqDisclosureList
          className="mx-auto mt-12 max-w-2xl"
          questionClassName="text-lg md:text-xl"
          items={markupIoFaqs.map((faq) => ({
            question: faq.question,
            content: (
              <p className="text-lg text-muted-foreground md:text-xl">
                {faq.answer}
              </p>
            ),
          }))}
        />
      </div>
    </section>
  );
}
