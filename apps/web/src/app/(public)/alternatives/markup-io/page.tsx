import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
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
import { markupIoAlternativesFaqs } from "./_features/markup-io-alternatives-faqs";
import {
  MARKUP_IO_ALTERNATIVES_CHECKED_ON,
  markupIoAlternativePicks,
  markupIoAlternatives,
  markupIoBusiness,
  markupIoExtraMarkUp,
  markupIoPro,
} from "./_helpers/markup-io-alternatives";

const toolCount = markupIoAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/markup-io`;
const title = `Markup.io alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `Markup.io alternatives: ${toolCount} tools compared on price, free plan and self-hosting, with honest pros and cons. Pricing checked ${MARKUP_IO_ALTERNATIVES_CHECKED_ON}.`;
const datePublished = "2026-12-02T00:00:00.000Z";
const dateModified = "2026-12-02T00:00:00.000Z";
const competitorName = "Markup.io";

const reasonsToLeave = [
  {
    title: "No free plan",
    body: `Markup.io starts at ${markupIoPro} a month for 50 MarkUps, after a 14-day trial. Freelancers and small teams who review a few pages a month still pay the full price.`,
  },
  {
    title: "Capped MarkUps on Pro and Business",
    body: `Pro tops out at 100 MarkUps a month and Business starts at ${markupIoBusiness} for 200. Every MarkUp over the allowance costs ${markupIoExtraMarkUp}.`,
  },
  {
    title: "Feedback stays in Markup.io",
    body: "Markup.io connects to Slack, Microsoft Teams and Zapier, but has no native issue tracker integration. Getting a comment into GitHub, Linear or Jira takes a Zapier workflow or a copy and paste.",
  },
  {
    title: "Little developer context",
    body: "A comment pinned on a page does not say which component, selector or network request was involved, so developers reproduce the bug before they can fix it.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "markup.io alternatives",
    "markup.io alternative",
    "markup io alternatives",
    "free markup.io alternative",
    "open source markup.io alternative",
    "sites like markup.io",
    "markup.io competitors",
    "visual feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/markup-io",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Markup.io alternatives"
        tools={markupIoAlternatives}
        pricingCheckedOn={MARKUP_IO_ALTERNATIVES_CHECKED_ON}
        title="The best Markup.io alternatives in 2026"
        description={`Markup.io is a capable review tool for websites, PDFs, images and videos, but it has no free plan and starts at ${markupIoPro} a month. We compared ${toolCount} alternatives on price, free plan, integrations and self-hosting, and say plainly when Markup.io is still the better fit.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Markup.io">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Markup.io alternatives compared`}
        >
          <AlternativesTable
            tools={markupIoAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${MARKUP_IO_ALTERNATIVES_CHECKED_ON}. FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Markup.io alternative is right for you?"
        >
          <AlternativesPicker
            picks={markupIoAlternativePicks}
            tools={markupIoAlternatives}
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
            {markupIoAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={markupIoAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="markup-io" />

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
          { name: "Markup.io alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={markupIoAlternativesFaqs} />
    </div>
  );
}
