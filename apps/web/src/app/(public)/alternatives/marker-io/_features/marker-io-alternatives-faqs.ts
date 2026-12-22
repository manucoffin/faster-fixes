import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { VsFaqItem } from "../../../vs/_features/vs-faq-section";
import {
  markerIoAgency,
  markerIoTeam,
} from "../_helpers/marker-io-alternatives";

const free = PLAN_LIMITS[SubscriptionPlanName.Free];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { usersnap, feedbucket } = COMPETITOR_PRICES;

// The /vs/marker-io FAQ answers the head-to-head questions: the two FAQs
// share no question.
export const markerIoAlternativesFaqs: VsFaqItem[] = [
  {
    question: "What is the best free Marker.io alternative?",
    answer: `FasterFixes, if clients report on a website: the hosted Free plan covers ${free.projects} project, ${free.feedbacks} feedback items and ${free.seats} member with no time limit and no card, and self-hosting is free at any team size. Userback is free for 2 seats but shows feedback for 7 days only. Jam is free for 30 recordings a month, and Ruttl for 1 project and 5 pages.`,
  },
  {
    question: "Is there a self-hosted Marker.io alternative?",
    answer:
      "Yes, FasterFixes, and it is the only one on this list. The dashboard, API and MCP server are licensed under AGPL-3.0 and the widget packages under MIT. You run the stack on your own infrastructure with Next.js, Postgres, Inngest and R2 or S3 storage. There is no license fee, but hosting, updates and backups become your responsibility.",
  },
  {
    question: "Which Marker.io alternative includes Jira on a cheaper plan?",
    answer: `FasterFixes syncs Jira both ways on Pro, at $${proPrice} a month. Feedbucket includes Jira on every plan, from ${formatPrice(feedbucket.plans.pro)} for ${feedbucket.plans.pro.seats} members, and Usersnap on every plan, from ${formatPublishedPrice(usersnap.plans.starter)} for ${usersnap.plans.starter.seats} seats. Marker.io reserves Jira for ${markerIoTeam.name}, at ${formatPrice(markerIoTeam)}, and for ${markerIoAgency.name}, at ${formatPrice(markerIoAgency)} by application. If you also need session replay, FasterFixes includes it, Usersnap does not and Feedbucket does not list it.`,
  },
  {
    question:
      "Which Marker.io alternatives do not charge for client reporters?",
    answer:
      "Most of them. FasterFixes, BugHerd, Userback and Feedbucket let any number of clients report without a paid seat, as Marker.io does. The difference in cost comes from team seats and projects, not from the people who comment. Ruttl and Jam price by user or by creator, so check who on your side needs an account.",
  },
  {
    question: "Which Marker.io alternatives have a browser extension?",
    answer:
      "Usersnap includes one on every plan, and Userback from its free plan. BugHerd offers an extension for sites where you cannot install its script. Jam runs from an extension too, but it records your screen rather than collecting client feedback on the page. FasterFixes has no extension: the widget is installed on the site, so reporters have nothing to add to their browser.",
  },
  {
    question: "Which Marker.io alternative is best for internal bug reports?",
    answer:
      "Jam, for most development teams. It is a recorder rather than a widget on a client site, and its free plan already includes console and network logs, Jira, Linear and MCP. If the reports come from clients or testers on a live site, a widget suits better: FasterFixes, BugHerd or Usersnap.",
  },
];
