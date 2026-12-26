import { APP_URL } from "@/app/_constants/app";
import { SITE_NAME } from "@/app/_constants/seo";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { FeatureCards } from "./_features/feature-cards";
import { FeaturesCta } from "./_features/features-cta";
import { FeaturesHero } from "./_features/features-hero";

const pageUrl = `${APP_URL}/features`;
const title = `Features · ${SITE_NAME}`;
const description =
  "A website annotation tool, a website bug reporting tool with a replay, video review, a kanban board and an MCP server for coding agents. Everything FasterFixes does, in one place.";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/features",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <FeaturesHero />

      <section className="w-full border-t pt-16 pb-20 md:pt-20 md:pb-28">
        <div className="container mx-auto px-4">
          <FeatureCards />
        </div>
      </section>

      <FeaturesCta title="Start collecting client feedback" />

      <BreadcrumbSchema
        items={[
          { name: "Home", url: APP_URL },
          { name: "Features", url: pageUrl },
        ]}
      />
    </div>
  );
}
