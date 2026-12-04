import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import {
  EXCHANGE_RATE_NOTE,
  formatAmount,
  formatPrice,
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
import { userbackAlternativesFaqs } from "./_features/userback-alternatives-faqs";
import {
  USERBACK_ALTERNATIVES_CHECKED_ON,
  userbackAlternativePicks,
  userbackAlternatives,
  userbackBusiness,
  userbackBusinessPlus,
  userbackExtraSeat,
  userbackTeam,
} from "./_helpers/userback-alternatives";

const toolCount = userbackAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/userback`;
const title = `Userback alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `Userback starts at ${formatPrice(userbackTeam)}/mo for ${userbackTeam.seats} seats and has no self-hosted option. ${toolCount} alternatives compared on price, free plan and self-hosting, one at $0.`;
const datePublished = "2026-12-02T00:00:00.000Z";
const dateModified = "2026-12-04T00:00:00.000Z";
const competitorName = "Userback";

const reasonsToLeave = [
  {
    title: "Seat bundles, not a flat price",
    body: `${userbackTeam.name} is ${formatPrice(userbackTeam)} a month for ${userbackTeam.seats} seats, ${userbackBusiness.name} ${formatPrice(userbackBusiness)} for ${userbackBusiness.seats} and ${userbackBusinessPlus.name} ${formatPrice(userbackBusinessPlus)} for ${userbackBusinessPlus.seats}. A team between two bundles pays for empty seats, or ${formatPrice(userbackExtraSeat)} a month for each extra one.`,
  },
  {
    title: "Developer context starts on Business",
    body: `Console logs, network requests and session replay start on ${userbackBusiness.name} at ${formatPrice(userbackBusiness)} a month, or ${formatAmount(userbackBusiness.billedYearlyAmount, "USD")} billed yearly. On ${userbackTeam.name}, developers reproduce the bug before they can fix it.`,
  },
  {
    title: "The free plan hides feedback after 7 days",
    body: "The free plan covers 2 seats and 2 sites, and keeps feedback visible for 7 days. Enough to evaluate the product, not to run a project on.",
  },
  {
    title: "Cloud only",
    body: "Userback is closed source, with no self-hosted edition. When a client contract requires feedback data to stay on your own servers, it is out of the running.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "userback alternatives",
    "userback alternative",
    "userback competitors",
    "free userback alternative",
    "open source userback alternative",
    "self-hosted userback alternative",
    "userback vs usersnap",
    "user feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/userback",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Userback alternatives"
        tools={userbackAlternatives}
        pricingCheckedOn={USERBACK_ALTERNATIVES_CHECKED_ON}
        title="The best Userback alternatives in 2027"
        description={`Userback is a capable feedback platform, with session replay, surveys and a feature portal in one subscription, but it is cloud only and sells seat bundles from ${formatPrice(userbackTeam)} a month. We compared ${toolCount} alternatives on price, free plan, integrations and self-hosting, and say plainly when Userback is still the better fit.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Userback">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Userback alternatives compared`}
        >
          <AlternativesTable
            tools={userbackAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${USERBACK_ALTERNATIVES_CHECKED_ON}. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Userback alternative is right for you?"
        >
          <AlternativesPicker
            picks={userbackAlternativePicks}
            tools={userbackAlternatives}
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
            {userbackAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={userbackAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="userback" />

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
          { name: "Userback alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={userbackAlternativesFaqs} />
    </div>
  );
}
