import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import {
  EXCHANGE_RATE_NOTE,
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import type { Metadata } from "next";
import { VsActions } from "../../vs/_features/vs-actions";
import { VsCrossLinks } from "../../vs/_features/vs-cross-links";
import { VsCtaSection } from "../../vs/_features/vs-cta-section";
import { VsFaqSection } from "../../vs/_features/vs-faq-section";
import { VsPointGrid } from "../../vs/_features/vs-point-grid";
import { VsSection } from "../../vs/_features/vs-section";
import { AlternativeReview } from "../_features/alternative-review";
import {
  ALTERNATIVES_ANCHORS,
  AlternativesHero,
} from "../_features/alternatives-hero";
import { AlternativesPicker } from "../_features/alternatives-picker";
import { AlternativesTable } from "../_features/alternatives-table";
import { usersnapAlternativesFaqs } from "./_features/usersnap-alternatives-faqs";
import {
  USERSNAP_ALTERNATIVES_CHECKED_ON,
  usersnapAlternativePicks,
  usersnapAlternatives,
  usersnapGrowth,
  usersnapStarter,
} from "./_helpers/usersnap-alternatives";

const toolCount = usersnapAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/usersnap`;
const title = `Usersnap alternatives: ${toolCount} tools, one self-hosted for $0`;
const description = `Usersnap has no free plan and starts at ${formatPrice(usersnapStarter)}/mo for ${usersnapStarter.seats} seats. ${toolCount} alternatives compared on price, free plan, self-hosting and report detail, one at $0.`;
const datePublished = "2026-12-07T00:00:00.000Z";
const dateModified = "2026-12-07T00:00:00.000Z";
const competitorName = "Usersnap";

const reasonsToLeave = [
  {
    title: "Two seats and no free plan",
    body: `${usersnapStarter.name} is ${formatPublishedPrice(usersnapStarter, " a month")} for ${usersnapStarter.seats} seats and ${usersnapStarter.projects} projects. ${usersnapGrowth.name}, which lifts the seat limit, is ${formatPublishedPrice(usersnapGrowth)} for ${usersnapGrowth.projects} projects, and every tier above is sized by projects too. There is a trial, but no free plan.`,
  },
  {
    title: "The report stops short of the code",
    body: "Usersnap captures console errors on every plan, but no DOM selector and no session replay. The reporter has to start a screen recording, so the minute before the bug is not in the report.",
  },
  {
    title: "Surveys lead the product",
    body: "In-app surveys, a public roadmap, idea voting and AI sentiment are the center of the tool. A team that only needs bug reports a developer can act on pays for a suite it will not open.",
  },
  {
    title: "Closed source, cloud only",
    body: "There is no self-hosted edition, the REST API starts on Premium and SSO is reserved for Enterprise. If client feedback has to stay on your own infrastructure, Usersnap cannot meet that.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "usersnap alternatives",
    "usersnap competitors",
    "usersnap free alternative",
    "free usersnap alternatives",
    "open source usersnap alternatives",
    "self-hosted usersnap alternatives",
    "usersnap alternatives for agencies",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/usersnap",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Usersnap alternatives"
        tools={usersnapAlternatives}
        pricingCheckedOn={USERSNAP_ALTERNATIVES_CHECKED_ON}
        title="The best Usersnap alternatives in 2027"
        description={`Usersnap is a feedback suite: in-app surveys, a public roadmap with voting, AI analysis and a bug reporter. If your product team runs those surveys and answers to that roadmap, it is still a sound choice. If the job is narrower, turning client comments into tasks a developer can fix, its project-based pricing is where it shows its limits. We compared ${toolCount} alternatives on price, free plan, integrations and self-hosting.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Usersnap">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Usersnap alternatives compared`}
        >
          <AlternativesTable
            tools={usersnapAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${USERSNAP_ALTERNATIVES_CHECKED_ON}. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Usersnap alternative is right for you?"
        >
          <AlternativesPicker
            picks={usersnapAlternativePicks}
            tools={usersnapAlternatives}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.reviews} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="Reviews"
          title={`The ${toolCount} alternatives, one by one`}
        >
          <div className="flex flex-col gap-8">
            {usersnapAlternatives.map((tool, index) => (
              <AlternativeReview
                key={tool.id}
                tool={tool}
                rank={index + 1}
                competitorName={competitorName}
              />
            ))}
          </div>
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.faq} className="scroll-mt-16">
        <VsFaqSection faqs={usersnapAlternativesFaqs} />
      </div>

      <VsCtaSection
        title="Turn client feedback into fixes"
        body="FasterFixes is free to self-host, or free to start on the hosted plan. Add the widget, invite a client, and the first report reaches your tracker in minutes."
        actions={
          <VsActions
            signupLabel="Try FasterFixes free"
            githubLabel="Self-host on GitHub"
          />
        }
      />
      <VsCrossLinks currentSlug="usersnap" />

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
          { name: "Usersnap alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={usersnapAlternativesFaqs} />
    </div>
  );
}
