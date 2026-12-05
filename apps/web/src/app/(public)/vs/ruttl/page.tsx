import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { HowToSchema } from "@/app/_components/seo/how-to-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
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
import { RuttlWhatIsSection } from "./_features/ruttl-what-is-section";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { VsFaqSection } from "../_features/vs-faq-section";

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
      <RuttlWhatIsSection />
      <RuttlFitSection />
      <RuttlMigrationSection />
      <VsFaqSection faqs={ruttlFaqs} />
      <RuttlCtaSection />
      <VsCrossLinks currentSlug="ruttl" />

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
          { name: "Ruttl alternative", url: pageUrl },
        ]}
      />
      <HowToSchema
        name="How to switch from Ruttl to FasterFixes"
        description="Migrate client feedback from Ruttl to FasterFixes in four steps."
        steps={migrationSteps.map((step) => ({
          name: step.label,
          text: step.body,
        }))}
      />
      <FaqSchema faqs={ruttlFaqs} />
    </div>
  );
}
