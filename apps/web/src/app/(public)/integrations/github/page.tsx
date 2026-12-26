import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { IntegrationBreadcrumb } from "../_components/integration-breadcrumb";
import { GithubCapabilitiesSection } from "./_features/github-capabilities-section";
import { GithubCtaSection } from "./_features/github-cta-section";
import { GithubHero } from "./_features/github-hero";
import { GithubHowItWorksSection } from "./_features/github-how-it-works-section";

const pageUrl = `${APP_URL}/integrations/github`;
// Title/meta lead with the job-to-be-done, not the generic "{Tool} integration" pattern,
// to lift CTR at page-1-adjacent positions where users compare similarly-ranked tool pages (ChatSEO 2026-07-07).
const title = "GitHub Issues from Visual Feedback: Screenshot + Context";
const description =
  "Turn client feedback into GitHub issues automatically: screenshot, CSS selector, component path, browser info included. Bidirectional status sync.";
const ogImageAlt =
  "FasterFixes GitHub integration: visual feedback to GitHub issues";
const datePublished = "2026-05-05T00:00:00.000Z";
const dateModified = "2026-05-05T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "visual feedback github integration",
    "client feedback github issues",
    "feedback widget github",
    "bug feedback github integration",
    "feedback tool github integration",
    "github issue from feedback",
    "website feedback github",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/integrations/github",
    title,
    description,
    imageAlt: ogImageAlt,
  }),
};

export default function Page() {
  return (
    <div>
      <div className="mx-auto px-4 pt-4">
        <IntegrationBreadcrumb label="GitHub" />
      </div>
      <GithubHero />
      <GithubCapabilitiesSection />
      <GithubHowItWorksSection />
      <GithubCtaSection />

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
          { name: "Integrations", url: `${APP_URL}/integrations/github` },
          { name: "GitHub", url: pageUrl },
        ]}
      />
    </div>
  );
}
