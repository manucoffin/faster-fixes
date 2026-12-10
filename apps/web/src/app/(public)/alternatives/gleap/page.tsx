import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  EXCHANGE_RATE_NOTE,
  formatAmount,
  formatPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { Metadata } from "next";
import { VsActions } from "../../vs/_features/vs-actions";
import { VsCrossLinks } from "../../vs/_features/vs-cross-links";
import { VsCtaSection } from "../../vs/_features/vs-cta-section";
import { VsFaqSection } from "../../vs/_features/vs-faq-section";
import { VsPointGrid } from "../../vs/_features/vs-point-grid";
import { VsSection } from "../../vs/_features/vs-section";
import { AlternativeReview } from "../_features/alternative-review";
import {
  ALTERNATIVES_ANCHORS,
  AlternativesHero,
} from "../_features/alternatives-hero";
import { AlternativesPicker } from "../_features/alternatives-picker";
import { AlternativesTable } from "../_features/alternatives-table";
import { gleapAlternativesFaqs } from "./_features/gleap-alternatives-faqs";
import {
  GLEAP_ALTERNATIVES_CHECKED_ON,
  gleapAlternativePicks,
  gleapAlternatives,
  gleapHobby,
  gleapTeam,
} from "./_helpers/gleap-alternatives";

const { otherPrices } = COMPETITOR_PRICES.gleap;
const usd = (amount: number) => formatAmount(amount, "USD");

const toolCount = gleapAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/gleap`;
const title = `Gleap alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `Gleap alternatives: ${toolCount} tools compared on price, free plan, live chat and replay. Gleap starts at ${usd(gleapHobby.billedYearlyAmount)}/mo, no free plan. One self-hosted for $0.`;
const datePublished = "2026-12-10T00:00:00.000Z";
const dateModified = "2026-12-10T00:00:00.000Z";
const competitorName = "Gleap";

const reasonsToLeave = [
  {
    title: "A support desk on the bill",
    body: "Gleap now sells AI customer support: live chat, an inbox, a help center and the Kai agent, with bug reporting as one channel. A team that only needs to know what broke on a website pays for a desk it will not staff.",
  },
  {
    title: "No free plan, and Hobby is narrow",
    body: `${gleapHobby.name} is ${usd(gleapHobby.billedYearlyAmount)} a month billed yearly, or ${formatPrice(gleapHobby)} monthly, for ${gleapHobby.seats} seat, ${gleapHobby.projects} project and no integrations. Jira, Linear, GitHub, session replay and the help center start on ${gleapTeam.name}, at ${usd(gleapTeam.billedYearlyAmount)} a month billed yearly.`,
  },
  {
    title: "AI is a second meter",
    body: `Kai is not included in any plan. It draws on a prepaid balance at about ${formatPrice(otherPrices.aiConversation)} per conversation, an estimate that depends on the model and the length of the conversation. The 7-day trial includes ${formatPrice(otherPrices.trialAiCredit)} of AI credit and asks for a card.`,
  },
  {
    title: "Closed source, cloud only",
    body: "You choose EU or US hosting at signup, but there is no self-hosted edition, and SSO is reserved for Enterprise. If client feedback has to stay on your own infrastructure, Gleap cannot meet that.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "gleap alternatives",
    "gleap competitors",
    "gleap free alternative",
    "free gleap alternatives",
    "open source gleap alternatives",
    "self-hosted gleap alternatives",
    "gleap alternatives for agencies",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/gleap",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Gleap alternatives"
        tools={gleapAlternatives}
        pricingCheckedOn={GLEAP_ALTERNATIVES_CHECKED_ON}
        title="The best Gleap alternatives in 2027"
        description={`Gleap now sells AI customer support, from ${usd(gleapHobby.billedYearlyAmount)} a month billed yearly for one seat, with no free plan. If your team answers users in live chat and wants bug reports in the same inbox, it is still a sound choice. If you came for bug reporting on a website, the widget is only part of what you pay for. We compared ${toolCount} alternatives on price, free plan, live chat, session replay and handoff to a coding agent.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Gleap">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Gleap alternatives compared`}
        >
          <AlternativesTable
            tools={gleapAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan, billed monthly where the vendor publishes a monthly rate, as listed on each vendor's pricing page and checked in ${GLEAP_ALTERNATIVES_CHECKED_ON}. Jam and Intercom publish yearly rates only. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Gleap alternative is right for you?"
        >
          <AlternativesPicker
            picks={gleapAlternativePicks}
            tools={gleapAlternatives}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.reviews} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="Reviews"
          title={`The ${toolCount} alternatives, one by one`}
        >
          <div className="flex flex-col gap-8">
            {gleapAlternatives.map((tool, index) => (
              <AlternativeReview
                key={tool.id}
                tool={tool}
                rank={index + 1}
                competitorName={competitorName}
              />
            ))}
          </div>
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.faq} className="scroll-mt-16">
        <VsFaqSection faqs={gleapAlternativesFaqs} />
      </div>

      <VsCtaSection
        title="Turn client feedback into fixes"
        body="FasterFixes is free to self-host, or free to start on the hosted plan. Add the widget, invite a client, and the first report reaches your tracker in minutes."
        actions={
          <VsActions
            signupLabel="Try FasterFixes free"
            githubLabel="Self-host on GitHub"
          />
        }
      />
      <VsCrossLinks currentSlug="gleap" />

      <WebPageSchema
        title={title}
        description={description}
        url={pageUrl}
        datePublished={datePublished}
        dateModified={dateModified}
        aboutId={`${APP_URL}#software`}
      />
      <BreadcrumbSchema
        items={[
          { name: "Home", url: APP_URL },
          { name: "Gleap alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={gleapAlternativesFaqs} />
    </div>
  );
}
