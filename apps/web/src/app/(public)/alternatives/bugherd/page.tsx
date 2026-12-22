import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import {
  EXCHANGE_RATE_NOTE,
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
import { bugherdAlternativesFaqs } from "./_features/bugherd-alternatives-faqs";
import {
  BUGHERD_ALTERNATIVES_CHECKED_ON,
  bugherdAlternativePicks,
  bugherdAlternatives,
  bugherdExtraSeat,
  bugherdPremium,
  bugherdStandard,
  bugherdStudio,
} from "./_helpers/bugherd-alternatives";

const toolCount = bugherdAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/bugherd`;
const title = `BugHerd alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `BugHerd starts at ${formatPrice(bugherdStandard)}/mo for ${bugherdStandard.seats} members, then ${formatPrice(bugherdExtraSeat)} per seat, with no free plan. ${toolCount} alternatives compared on price, free plan and self-hosting, one at $0.`;
const datePublished = "2026-12-02T00:00:00.000Z";
const dateModified = "2026-12-22T00:00:00.000Z";
const competitorName = "BugHerd";

const reasonsToLeave = [
  {
    title: "Per-seat pricing compounds",
    body: `${bugherdStandard.name} is ${formatPrice(bugherdStandard)} a month for ${bugherdStandard.seats} members, then ${formatPrice(bugherdExtraSeat)} a month for each extra one. ${bugherdStudio.name} is ${formatPrice(bugherdStudio)} for ${bugherdStudio.seats} and ${bugherdPremium.name} ${formatPrice(bugherdPremium)} for ${bugherdPremium.seats}, so the bill grows with the team.`,
  },
  {
    title: "No free plan",
    body: `A 7-day trial, then ${formatPrice(bugherdStandard)} a month at minimum: a real commitment before you know whether the tool fits your clients.`,
  },
  {
    title: "Debug context waits for Premium",
    body: `On ${bugherdStandard.name} and ${bugherdStudio.name}, a task carries a screenshot, the URL and browser data. Console logs and session replay, limited to the last 40 seconds, start on ${bugherdPremium.name} at ${formatPrice(bugherdPremium)} a month, as do Linear and Jira sync.`,
  },
  {
    title: "Closed source, cloud only",
    body: "All feedback data lives on BugHerd's infrastructure. There is no self-hosted edition and no public source code to audit, so client feedback cannot stay on your own servers.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "bugherd alternatives",
    "bugherd alternative",
    "alternatives to bugherd",
    "bugherd competitors",
    "free bugherd alternative",
    "open source bugherd alternative",
    "self-hosted bugherd alternative",
    "bugherd vs marker.io",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/bugherd",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="BugHerd alternatives"
        tools={bugherdAlternatives}
        pricingCheckedOn={BUGHERD_ALTERNATIVES_CHECKED_ON}
        title="The best BugHerd alternatives in 2027"
        description={`BugHerd is a proven tool for non-technical clients, but it has no free plan and its per-seat pricing compounds fast: ${formatPrice(bugherdStandard)} a month for ${bugherdStandard.seats} members, then ${formatPrice(bugherdExtraSeat)} for each extra one. We compared ${toolCount} alternatives on price, free plan, integrations and self-hosting, and say plainly when BugHerd is still the better fit.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond BugHerd">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} BugHerd alternatives compared`}
        >
          <AlternativesTable
            tools={bugherdAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${BUGHERD_ALTERNATIVES_CHECKED_ON}. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which BugHerd alternative is right for you?"
        >
          <AlternativesPicker
            picks={bugherdAlternativePicks}
            tools={bugherdAlternatives}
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
            {bugherdAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={bugherdAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="bugherd" />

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
          { name: "BugHerd alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={bugherdAlternativesFaqs} />
    </div>
  );
}
