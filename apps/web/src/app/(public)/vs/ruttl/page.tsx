import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { APP_URL } from "@/app/_constants/app";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatAmount } from "@/app/(public)/_helpers/format-competitor-price";
import type { Metadata } from "next";
import { RuttlComparisonSection } from "./_features/ruttl-comparison-section";
import { RuttlCtaSection } from "./_features/ruttl-cta-section";
import { ruttlFaqs } from "./_features/ruttl-faqs";
import { RuttlFitSection } from "./_features/ruttl-fit-section";
import { RuttlHero } from "./_features/ruttl-hero";
import {
  RuttlMigrationSection,
  migrationSteps,
} from "./_features/ruttl-migration-section";
import { RuttlPricingSection } from "./_features/ruttl-pricing-section";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { VsFaqSection } from "../_features/vs-faq-section";
import { VsPageSchemas } from "../_features/vs-page-schemas";
import { VsWhatIsSection } from "../_features/vs-what-is-section";

const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { pro } = COMPETITOR_PRICES.ruttl.plans;
const teamSize = 5;

const pageUrl = `${APP_URL}/vs/ruttl`;
const title = "Ruttl Alternative: Open-Source, Self-Hosted, No Seat Fees";
const description = `Ruttl costs ${formatAmount(pro.amount * teamSize, pro.currency)}/mo for a ${teamSize}-person team. FasterFixes is open source, free to self-host or $${proPrice}/mo flat, with MCP for Claude Code and Cursor.`;
const datePublished = "2026-05-12T00:00:00.000Z";
const dateModified = "2026-12-05T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  // The plural "alternatives" queries belong to /alternatives/ruttl.
  keywords: [
    "Ruttl alternative",
    "Ruttl vs FasterFixes",
    "Ruttl pricing",
    "Ruttl free plan",
    "Ruttl open source alternative",
    "Ruttl self-hosted alternative",
    "switching from Ruttl",
    "self-hosted feedback widget",
    "feedback widget for developers",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/vs/ruttl",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <RuttlHero />
      <RuttlComparisonSection />
      <RuttlPricingSection />
      <VsWhatIsSection />
      <RuttlFitSection />
      <RuttlMigrationSection />
      <VsFaqSection faqs={ruttlFaqs} />
      <RuttlCtaSection />
      <VsCrossLinks currentSlug="ruttl" />

      <VsPageSchemas
        competitorName="Ruttl"
        title={title}
        description={description}
        url={pageUrl}
        datePublished={datePublished}
        dateModified={dateModified}
        migrationSteps={migrationSteps}
        faqs={ruttlFaqs}
      />
    </div>
  );
}
