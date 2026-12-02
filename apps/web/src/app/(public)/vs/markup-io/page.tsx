import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { APP_URL } from "@/app/_constants/app";
import { SITE_NAME } from "@/app/_constants/seo";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { MarkupIoBreadcrumb } from "./_features/markup-io-breadcrumb";
import { MarkupIoCapabilitiesSection } from "./_features/markup-io-capabilities-section";
import { MarkupIoComparisonSection } from "./_features/markup-io-comparison-section";
import { MarkupIoCtaSection } from "./_features/markup-io-cta-section";
import {
  MarkupIoFaqSection,
  markupIoFaqs,
} from "./_features/markup-io-faq-section";
import { MarkupIoHero } from "./_features/markup-io-hero";
import { MarkupIoHonestTakeSection } from "./_features/markup-io-honest-take-section";
import { markupIoPro } from "./_helpers/markup-io-prices";
import { MarkupIoPricingSection } from "./_features/markup-io-pricing-section";
import { MarkupIoWhySwitchSection } from "./_features/markup-io-why-switch-section";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const proSeats = PLAN_LIMITS[SubscriptionPlanName.Pro].seats;

const pageUrl = `${APP_URL}/vs/markup-io`;
const title = `Markup.io vs ${SITE_NAME}: pricing, self-hosting, MCP`;
const description = `Markup.io: ${markupIoPro}/mo for 50 MarkUps, no free plan. ${SITE_NAME}: $0 self-hosted, $${proPrice}/mo for ${proSeats} members, feedback to Linear, Jira and Claude Code.`;
const datePublished = "2026-05-12T00:00:00.000Z";
const dateModified = "2026-12-02T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  // The plural "alternatives" queries belong to /alternatives/markup-io.
  keywords: [
    "markup.io vs faster fixes",
    "markup.io pricing",
    "markup.io review",
    "markup.io free plan",
    "markup.io mcp",
    "switching from markup.io",
    "is markup.io worth it",
    "self-hosted feedback widget",
    "visual feedback tool for developers",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/vs/markup-io",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <MarkupIoBreadcrumb />
      <MarkupIoHero />
      <MarkupIoWhySwitchSection />
      <MarkupIoComparisonSection />
      <MarkupIoCapabilitiesSection />
      <MarkupIoPricingSection />
      <MarkupIoHonestTakeSection />
      <MarkupIoFaqSection />
      <MarkupIoCtaSection />
      <VsCrossLinks currentSlug="markup-io" />

      <SoftwareApplicationSchema />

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
          { name: `Markup.io vs ${SITE_NAME}`, url: pageUrl },
        ]}
      />
      <FaqSchema faqs={markupIoFaqs} />
    </div>
  );
}
