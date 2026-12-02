import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import type { VsFaqItem } from "../../../vs/_features/vs-faq-section";
import {
  markupIoBusiness,
  markupIoPro,
} from "../_helpers/markup-io-alternatives";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];

export const markupIoAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best Markup.io alternative?",
    answer:
      "It depends on where your feedback has to go. For developer teams that ship fixes through GitHub, Linear, Jira or an AI coding agent, FasterFixes covers it from $0. Teams that live in Jira tend to pick Marker.io. Teams who like Markup.io's link-based review workflow will feel at home in Pastel.",
  },
  {
    question: "Is there a free Markup.io alternative?",
    answer:
      "Yes. FasterFixes, Pastel, Ruttl and Userback all have a free plan, with limits. FasterFixes is the only one you can also self-host for free, with no limit on projects or feedback.",
  },
  {
    question: "Is there an open-source Markup.io alternative?",
    answer:
      "FasterFixes is open source under AGPL-3.0 and runs on your own server. None of the other tools in this comparison publish their code or offer self-hosting.",
  },
  {
    question: "How much does Markup.io cost in 2026?",
    answer: `Markup.io Pro is ${markupIoPro} a month with 50 MarkUps a month, and Business is ${markupIoBusiness} a month with 200. Yearly billing gives two months free. There is no free plan, only a 14-day trial. Prices were checked on Markup.io's pricing page in December 2026.`,
  },
  {
    question: "Which Markup.io alternative works with Jira or Linear?",
    answer: `FasterFixes includes GitHub, Linear and Jira from $${proPrice} a month. Marker.io and Feedbucket also sync with both, while BugHerd and Userback keep their Jira integrations on higher tiers.`,
  },
  {
    question: "Which alternative can review PDFs like Markup.io?",
    answer:
      "Ruttl reviews PDFs, and Pastel covers screenshots and other assets. FasterFixes, BugHerd, Feedbucket and Marker.io focus on websites. If PDF proofing is most of your work, Markup.io itself is still a strong choice.",
  },
  {
    question: "What is the difference between Markup.io and Marker.io?",
    answer:
      "They are different products with similar names. Markup.io is a visual review tool for websites, PDFs, images and videos. Marker.io is a bug reporting widget for websites that syncs reports into issue trackers like Jira.",
  },
];
