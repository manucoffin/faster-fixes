import { APP_URL } from "@/app/_constants/app";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPublishedPrice } from "@/app/(public)/_helpers/format-competitor-price";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { BugherdComparisonSection } from "./_features/bugherd-comparison-section";
import { BugherdCtaSection } from "./_features/bugherd-cta-section";
import { bugherdFaqs } from "./_features/bugherd-faqs";
import { BugherdFitSection } from "./_features/bugherd-fit-section";
import { BugherdHero } from "./_features/bugherd-hero";
import {
  BugherdMigrationSection,
  migrationSteps,
} from "./_features/bugherd-migration-section";
import { BugherdPricingSection } from "./_features/bugherd-pricing-section";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { VsFaqSection } from "../_features/vs-faq-section";
import { VsPageSchemas } from "../_features/vs-page-schemas";
import { VsWhatIsSection } from "../_features/vs-what-is-section";

const { standard } = COMPETITOR_PRICES.bugherd.plans;

const pageUrl = `${APP_URL}/vs/bugherd`;
const title = "BugHerd Alternative: Open-Source, Self-Hosted, No Seat Fees";
const description = `BugHerd costs ${formatPublishedPrice(standard, "/mo")} for ${standard.seats} members. FasterFixes is an open-source feedback widget, free to self-host, with MCP for Claude Code and Cursor.`;
const datePublished = "2026-04-25T00:00:00.000Z";
const dateModified = "2026-12-22T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "BugHerd alternative",
    "BugHerd free alternative",
    "BugHerd open source alternative",
    "BugHerd vs FasterFixes",
    "open source bug reporting tool",
    "self-hosted feedback widget",
    "feedback widget for developers",
    "feedback widget for Next.js",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/vs/bugherd",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <BugherdHero />
      <BugherdComparisonSection />
      <BugherdPricingSection />
      <VsWhatIsSection />
      <BugherdFitSection />
      <BugherdMigrationSection />
      <VsFaqSection faqs={bugherdFaqs} />
      <BugherdCtaSection />
      <VsCrossLinks currentSlug="bugherd" />

      <VsPageSchemas
        competitorName="BugHerd"
        title={title}
        description={description}
        url={pageUrl}
        datePublished={datePublished}
        dateModified={dateModified}
        migrationSteps={migrationSteps}
        faqs={bugherdFaqs}
      />
    </div>
  );
}
