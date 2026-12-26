import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { APP_URL } from "@/app/_constants/app";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatBilledYearly } from "@/app/(public)/_helpers/format-competitor-price";
import type { Metadata } from "next";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { VsFaqSection } from "../_features/vs-faq-section";
import { VsPageSchemas } from "../_features/vs-page-schemas";
import { GleapComparisonSection } from "./_features/gleap-comparison-section";
import { GleapCtaSection } from "./_features/gleap-cta-section";
import { gleapFaqs } from "./_features/gleap-faqs";
import { GleapFitSection } from "./_features/gleap-fit-section";
import { GleapHero } from "./_features/gleap-hero";
import {
  GleapMigrationSection,
  migrationSteps,
} from "./_features/gleap-migration-section";
import { GleapPlatformSection } from "./_features/gleap-platform-section";
import { GleapPricingSection } from "./_features/gleap-pricing-section";
import { GleapWhatIsSection } from "./_features/gleap-what-is-section";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { hobby } = COMPETITOR_PRICES.gleap.plans;

const pageUrl = `${APP_URL}/vs/gleap`;
const title = "Gleap vs FasterFixes: pricing, features and fit";
const description = `Gleap vs FasterFixes on pricing, self-hosting and feedback workflow. Gleap from ${formatBilledYearly(hobby)}/mo. FasterFixes $0 self-hosted or $${proPrice}/mo flat for ${proPlan.seats} members.`;
const datePublished = "2026-05-03T00:00:00.000Z";
const dateModified = "2026-12-10T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  // The plural "alternatives" queries belong to /alternatives/gleap.
  keywords: [
    "Gleap vs FasterFixes",
    "Gleap comparison",
    "Gleap alternative",
    "Gleap pricing",
    "Gleap free plan",
    "Gleap review",
    "Gleap MCP",
    "Gleap open source alternative",
    "switching from Gleap",
    "feedback widget for developers",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/vs/gleap",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <GleapHero />
      <GleapPlatformSection />
      <GleapComparisonSection />
      <GleapPricingSection />
      <GleapWhatIsSection />
      <GleapFitSection />
      <GleapMigrationSection />
      <VsFaqSection faqs={gleapFaqs} />
      <GleapCtaSection />
      <VsCrossLinks currentSlug="gleap" />

      <VsPageSchemas
        competitorName="Gleap"
        breadcrumbLabel="Gleap vs FasterFixes"
        title={title}
        description={description}
        url={pageUrl}
        datePublished={datePublished}
        dateModified={dateModified}
        migrationSteps={migrationSteps}
        migrationDescription="Move website bug reporting from Gleap to FasterFixes in four steps."
        faqs={gleapFaqs}
      />
    </div>
  );
}
