import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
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
import { atarimAlternativesFaqs } from "./_features/atarim-alternatives-faqs";
import {
  ATARIM_ALTERNATIVES_CHECKED_ON,
  atarimAiCredits,
  atarimAlternativePicks,
  atarimAlternatives,
  atarimPro,
} from "./_helpers/atarim-alternatives";

const toolCount = atarimAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/atarim`;
const title = `Atarim alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `Atarim ${atarimPro.name} is ${formatPrice(atarimPro)}/mo, with AI credits on top. ${toolCount} alternatives compared on price, free plan, developer context and self-hosting, one at $0.`;
const datePublished = "2026-12-04T00:00:00.000Z";
const dateModified = "2026-12-04T00:00:00.000Z";
const competitorName = "Atarim";
const atarimProYearly = formatAmount(
  atarimPro.billedYearlyAmount,
  atarimPro.currency,
);

const reasonsToLeave = [
  {
    title: "A high floor for feedback alone",
    body: `After the free plan, the only self-serve plan is ${atarimPro.name}, at ${formatPrice(atarimPro)} a month or ${atarimProYearly} billed yearly. Its flat price pays off for a large team, less for a small agency that only needs clients to comment.`,
  },
  {
    title: "AI credits are a second bill",
    body: `AI design reviews, SEO research and agent replies draw on credits. ${atarimPro.name} includes 5,000 a month, and each extra 1,000 costs ${formatPrice(atarimAiCredits)}, so heavy use is hard to budget in advance.`,
  },
  {
    title: "Developers get a screenshot, not the bug",
    body: "A task carries a screenshot, the URL, the browser and the screen size, but no console logs, network requests, DOM selector or session replay. Linear is not among the listed integrations.",
  },
  {
    title: "No self-hosting, no source",
    body: "Atarim is proprietary and cloud-only: all client feedback lives on its infrastructure, with no self-hosted edition and no public code.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "atarim alternatives",
    "atarim alternative",
    "alternatives to atarim",
    "atarim competitors",
    "free atarim alternative",
    "open source atarim alternative",
    "self-hosted atarim alternative",
    "atarim vs bugherd",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/atarim",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Atarim alternatives"
        tools={atarimAlternatives}
        pricingCheckedOn={ATARIM_ALTERNATIVES_CHECKED_ON}
        title="The best Atarim alternatives in 2027"
        description={`Atarim is a capable platform for WordPress and creative agencies, built around AI reviews and a client portal. It also starts at ${formatPrice(atarimPro)} a month, bills AI work in credits, and gives developers little to debug with. We compared ${toolCount} alternatives on price, free plan, developer context and self-hosting, and say plainly when Atarim is still the better fit.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Atarim">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Atarim alternatives compared`}
        >
          <AlternativesTable
            tools={atarimAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${ATARIM_ALTERNATIVES_CHECKED_ON}. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Atarim alternative is right for you?"
        >
          <AlternativesPicker
            picks={atarimAlternativePicks}
            tools={atarimAlternatives}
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
            {atarimAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={atarimAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="atarim" />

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
          { name: "Atarim alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={atarimAlternativesFaqs} />
    </div>
  );
}
