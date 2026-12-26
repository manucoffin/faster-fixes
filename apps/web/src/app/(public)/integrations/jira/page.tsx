import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { IntegrationBreadcrumb } from "../_components/integration-breadcrumb";
import { JiraCapabilitiesSection } from "./_features/jira-capabilities-section";
import { JiraCtaSection } from "./_features/jira-cta-section";
import { JiraHero } from "./_features/jira-hero";
import { JiraHowItWorksSection } from "./_features/jira-how-it-works-section";

const pageUrl = `${APP_URL}/integrations/jira`;
// Title/meta lead with the job-to-be-done, and the meta surfaces category-based sync as the
// differentiator: Userback, Marker.io and BugHerd all title on "{Tool} + Jira" and claim generic
// "2-way sync" without saying how it survives custom workflows (ChatSEO 2026-07-19).
const title = "Client Feedback → Jira Issues, Synced by Status Category";
const description =
  "Turn client feedback into Jira issues with screenshot links, component paths, and diagnostics. Status sync tracks Jira's category, not name. Works with any workflow.";
const ogImageAlt =
  "Faster Fixes feedback panel showing a linked Jira issue with status category sync";
const datePublished = "2026-07-19T00:00:00.000Z";
const dateModified = "2026-07-19T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "jira integration client feedback",
    "jira bug tracking screenshot",
    "jira issue from bug report",
    "jira status sync custom workflow",
    "visual feedback jira cloud",
    "jira oauth bug tracker",
    "jira adf issue formatting",
    "automatic jira issue creation",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/integrations/jira",
    title,
    description,
    imageAlt: ogImageAlt,
  }),
};

export default function Page() {
  return (
    <div>
      <div className="mx-auto px-4 pt-4">
        <IntegrationBreadcrumb label="Jira" />
      </div>
      <JiraHero />
      <JiraCapabilitiesSection />
      <JiraHowItWorksSection />
      <JiraCtaSection />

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
          { name: "Integrations", url: `${APP_URL}/integrations/jira` },
          { name: "Jira", url: pageUrl },
        ]}
      />
    </div>
  );
}
