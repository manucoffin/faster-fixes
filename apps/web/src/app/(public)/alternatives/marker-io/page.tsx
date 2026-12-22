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
import { markerIoAlternativesFaqs } from "./_features/marker-io-alternatives-faqs";
import {
  MARKER_IO_ALTERNATIVES_CHECKED_ON,
  markerIoAlternativePicks,
  markerIoAlternatives,
  markerIoAgency,
  markerIoStarter,
  markerIoTeam,
} from "./_helpers/marker-io-alternatives";

const { otherPrices } = COMPETITOR_PRICES.markerIo;
const usd = (amount: number) => formatAmount(amount, "USD");

const toolCount = markerIoAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/marker-io`;
const title = `Marker.io alternatives in 2027: ${toolCount} tools compared`;
const description = `Compare the best Marker.io alternatives in 2027: ${toolCount} tools on price, free plan, Jira and Linear sync and session replay, with one self-hosted for $0.`;
const datePublished = "2026-12-22T00:00:00.000Z";
const dateModified = "2026-12-22T00:00:00.000Z";
const competitorName = "Marker.io";

const reasonsToLeave = [
  {
    title: "Per-seat pricing adds up",
    body: `${markerIoStarter.name} is ${formatPrice(markerIoStarter)} a month for ${markerIoStarter.seats} seats, and each extra seat costs ${formatPrice(otherPrices.extraSeat)} a month depending on the plan. Clients report for free, but every developer, designer and project manager who joins is on the bill.`,
  },
  {
    title: "Jira needs a higher plan",
    body: `Jira starts on ${markerIoTeam.name}, at ${formatPrice(markerIoTeam)} a month or ${usd(markerIoTeam.billedYearlyAmount)} billed yearly. ${markerIoAgency.name} includes it for ${formatPrice(markerIoAgency)}, by application and for eligible agencies only. ${markerIoStarter.name} connects GitHub, Linear, Trello, Asana, ClickUp and GitLab, but not Jira.`,
  },
  {
    title: "Starter leaves out the debug context",
    body: `Session replay, console logs and network requests are not on ${markerIoStarter.name}. A small team moves from ${formatPrice(markerIoStarter)} to ${formatPrice(markerIoTeam)} a month to see what happened in the browser when a client reported a bug.`,
  },
  {
    title: "No free plan, no self-hosting",
    body: "After a 15-day trial, every plan is paid. Marker.io is closed source and cloud only, with data centers in Europe, so feedback cannot stay on your own infrastructure.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "marker.io alternatives",
    "marker io alternatives",
    "marker.io competitors",
    "free marker.io alternatives",
    "open source marker.io alternatives",
    "self-hosted marker.io alternatives",
    "tools like marker.io",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/marker-io",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Marker.io alternatives"
        tools={markerIoAlternatives}
        pricingCheckedOn={MARKER_IO_ALTERNATIVES_CHECKED_ON}
        title="The best Marker.io alternatives in 2027"
        description={`Marker.io is a solid website feedback tool, and still the simplest choice if you want Asana or ClickUp sync from the first plan. Teams usually look elsewhere for three reasons: per-seat pricing, Jira and session replay reserved for higher plans, and no self-hosted option. We compared ${toolCount} alternatives on those points, with prices, limits and integrations as published in ${MARKER_IO_ALTERNATIVES_CHECKED_ON}.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Marker.io">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Marker.io alternatives compared`}
        >
          <AlternativesTable
            tools={markerIoAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan, billed monthly where the vendor publishes a monthly rate, as listed on each vendor's pricing page and checked in ${MARKER_IO_ALTERNATIVES_CHECKED_ON}. Jam publishes a yearly rate only. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Marker.io alternative is right for you?"
        >
          <AlternativesPicker
            picks={markerIoAlternativePicks}
            tools={markerIoAlternatives}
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
            {markerIoAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={markerIoAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="marker-io" />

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
          { name: "Marker.io alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={markerIoAlternativesFaqs} />
    </div>
  );
}
