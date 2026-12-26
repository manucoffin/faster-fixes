import { APP_URL } from "@/app/_constants/app";
import { SITE_NAME } from "@/app/_constants/seo";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { HowToSchema } from "@/app/_components/seo/how-to-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { IntegrationBreadcrumb } from "../_components/integration-breadcrumb";
import { McpCtaSection } from "./_features/mcp-cta-section";
import { McpFaqSection, mcpFaqs } from "./_features/mcp-faq-section";
import { McpHero } from "./_features/mcp-hero";
import {
  McpHowItWorksSection,
  mcpSetupSteps,
} from "./_features/mcp-how-it-works-section";
import { McpMigrationSection } from "./_features/mcp-migration-section";
import { McpReproSection } from "./_features/mcp-repro-section";
import { McpSecuritySection } from "./_features/mcp-security-section";
import { McpToolsSection } from "./_features/mcp-tools-section";

const pageUrl = `${APP_URL}/integrations/mcp`;
// Names the tool call and its payload rather than what the server is, and stays
// short enough not to be truncated in search results.
const title = `MCP server: fix client feedback in Claude Code - ${SITE_NAME}`;
const description =
  "Your agent calls list_feedbacks and gets the screenshot, DOM selector, React tree, console logs and network requests, then fixes it from the terminal.";
const ogImageAlt =
  "FasterFixes MCP server: an AI coding agent fetching client feedback with a full repro bundle";
const datePublished = "2026-06-03T00:00:00.000Z";
const dateModified = "2026-12-17T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "feedback tool mcp",
    "website feedback mcp server",
    "client feedback mcp",
    "mcp server bug reports",
    "claude code feedback",
    "cursor feedback mcp",
    "ai coding agent feedback",
    "model context protocol feedback",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/integrations/mcp",
    title,
    description,
    imageAlt: ogImageAlt,
  }),
};

export default function Page() {
  return (
    <div>
      <div className="mx-auto px-4 pt-4">
        <IntegrationBreadcrumb label="MCP server" />
      </div>
      <McpHero />
      <McpReproSection />
      <McpToolsSection />
      <McpHowItWorksSection />
      <McpMigrationSection />
      <McpSecuritySection />
      <McpFaqSection />
      <McpCtaSection />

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
          { name: "Integrations", url: `${APP_URL}/integrations/mcp` },
          { name: "MCP server", url: pageUrl },
        ]}
      />
      <HowToSchema
        name="How to connect the Faster Fixes MCP server to your coding agent"
        description="Fetch, fix, and resolve client feedback from your editor in three steps."
        steps={mcpSetupSteps.map((step) => ({
          name: step.label,
          text: step.body,
        }))}
      />
      <FaqSchema faqs={mcpFaqs} />
    </div>
  );
}
