import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { HowToSchema } from "@/app/_components/seo/how-to-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPrice } from "@/app/(public)/_helpers/format-competitor-price";
import type { Metadata } from "next";
import { UsersnapComparisonSection } from "./_features/usersnap-comparison-section";
import { UsersnapCtaSection } from "./_features/usersnap-cta-section";
import { UsersnapWhatIsSection } from "./_features/usersnap-what-is-section";
import { usersnapFaqs } from "./_features/usersnap-faqs";
import { UsersnapFitSection } from "./_features/usersnap-fit-section";
import { UsersnapHero } from "./_features/usersnap-hero";
import {
  UsersnapMigrationSection,
  migrationSteps,
} from "./_features/usersnap-migration-section";
import { UsersnapPricingSection } from "./_features/usersnap-pricing-section";
import { VsCrossLinks } from "../_features/vs-cross-links";
import { VsFaqSection } from "../_features/vs-faq-section";

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const { starter } = COMPETITOR_PRICES.usersnap.plans;

const pageUrl = `${APP_URL}/vs/usersnap`;
const title = "Usersnap Alternative: Open-Source, Flat Price, Self-Hosted";
const description = `Usersnap starts at ${formatPrice(starter)}/mo for ${starter.seats} seats and ${starter.projects} projects. FasterFixes is open source, $${proPrice}/mo flat for ${proPlan.seats} members, or $0 self-hosted.`;
const datePublished = "2026-04-27T00:00:00.000Z";
const dateModified = "2026-12-07T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  // The plural "alternatives" queries belong to /alternatives/usersnap.
  keywords: [
    "Usersnap alternative",
    "Usersnap vs FasterFixes",
    "Usersnap pricing",
    "Usersnap free plan",
    "Usersnap MCP",
    "Usersnap open source alternative",
    "self-hosted Usersnap alternative",
    "switching from Usersnap",
    "self-hosted feedback widget",
    "feedback widget for developers",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/vs/usersnap",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <UsersnapHero />
      <UsersnapComparisonSection />
      <UsersnapPricingSection />
      <UsersnapWhatIsSection />
      <UsersnapFitSection />
      <UsersnapMigrationSection />
      <VsFaqSection faqs={usersnapFaqs} />
      <UsersnapCtaSection />
      <VsCrossLinks currentSlug="usersnap" />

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
          { name: "Usersnap alternative", url: pageUrl },
        ]}
      />
      <HowToSchema
        name="How to switch from Usersnap to FasterFixes"
        description="Migrate client feedback from Usersnap to FasterFixes in four steps."
        steps={migrationSteps.map((step) => ({
          name: step.label,
          text: step.body,
        }))}
      />
      <FaqSchema faqs={usersnapFaqs} />
    </div>
  );
}
