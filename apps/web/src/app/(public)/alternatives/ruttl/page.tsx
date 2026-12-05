import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import {
  EXCHANGE_RATE_NOTE,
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
import { ruttlAlternativesFaqs } from "./_features/ruttl-alternatives-faqs";
import {
  RUTTL_ALTERNATIVES_CHECKED_ON,
  RUTTL_TEAM_SIZE,
  ruttlAlternativePicks,
  ruttlAlternatives,
  ruttlPro,
  ruttlTeamMonthly,
} from "./_helpers/ruttl-alternatives";

const toolCount = ruttlAlternatives.length;
const pageUrl = `${APP_URL}/alternatives/ruttl`;
const title = `Ruttl alternatives: ${toolCount} tools compared, one self-hosted for $0`;
const description = `Ruttl Pro is ${formatPrice(ruttlPro)} per user per month, so ${RUTTL_TEAM_SIZE} people pay ${ruttlTeamMonthly}. ${toolCount} alternatives compared on price, free plan and self-hosting, one at $0.`;
const datePublished = "2026-12-05T00:00:00.000Z";
const dateModified = "2026-12-05T00:00:00.000Z";
const competitorName = "Ruttl";

const reasonsToLeave = [
  {
    title: "Per-user pricing compounds",
    body: `Ruttl Pro is ${formatPrice(ruttlPro)} per user per month, so a ${RUTTL_TEAM_SIZE}-person team pays ${ruttlTeamMonthly} a month before anyone asks about Business, which is priced on request. Every new teammate raises the bill.`,
  },
  {
    title: "The free plan is one project deep",
    body: "Basic gives you 1 project, 5 pages and 1 GB of storage: enough to try the product on one review, not to run a full review cycle across a client's staging site.",
  },
  {
    title: "The report stops at the comment",
    body: "Ruttl documents no console logs, network requests or session replay, and no MCP server for Claude Code or Cursor. Its Jira, Trello, ClickUp and Asana integrations send a card one way, and there is no GitHub or Linear integration.",
  },
  {
    title: "Cloud only, closed source",
    body: "Screenshots, client comments and project data live on Ruttl's infrastructure, with no self-hosted edition. If a client contract says review data stays in your cloud, Ruttl cannot meet it.",
  },
];

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "ruttl alternatives",
    "ruttl alternative",
    "ruttl competitors",
    "free ruttl alternative",
    "open source ruttl alternative",
    "self-hosted ruttl alternative",
    "ruttl vs bugherd",
    "ruttl vs marker.io",
    "website feedback tools",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/alternatives/ruttl",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <AlternativesHero
        breadcrumbLabel="Ruttl alternatives"
        tools={ruttlAlternatives}
        pricingCheckedOn={RUTTL_ALTERNATIVES_CHECKED_ON}
        title="The best Ruttl alternatives in 2027"
        description={`Ruttl is a capable visual feedback tool, and for one or two reviewers at ${formatPrice(ruttlPro)} a user it is still the cheaper call. It stops being the better fit when you need to self-host, when feedback has to reach GitHub or Linear, or when a report must carry enough context that nobody asks a follow-up question. We compared ${toolCount} alternatives on price, free plan, integrations and self-hosting.`}
      />

      <VsSection eyebrow="Why switch" title="Why teams look beyond Ruttl">
        <VsPointGrid points={reasonsToLeave} />
      </VsSection>

      <div id={ALTERNATIVES_ANCHORS.compare} className="scroll-mt-16">
        <VsSection
          tone="muted"
          eyebrow="At a glance"
          title={`${toolCount} Ruttl alternatives compared`}
        >
          <AlternativesTable
            tools={ruttlAlternatives}
            competitorName={competitorName}
            footnote={`Starting price is the lowest paid plan billed monthly, as published on each vendor's pricing page and checked in ${RUTTL_ALTERNATIVES_CHECKED_ON}. ${EXCHANGE_RATE_NOTE} FasterFixes is our product: each review below says when another tool is the better pick.`}
          />
        </VsSection>
      </div>

      <div id={ALTERNATIVES_ANCHORS.pick} className="scroll-mt-16">
        <VsSection
          eyebrow="Pick by need"
          title="Which Ruttl alternative is right for you?"
        >
          <AlternativesPicker
            picks={ruttlAlternativePicks}
            tools={ruttlAlternatives}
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
            {ruttlAlternatives.map((tool, index) => (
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
        <VsFaqSection faqs={ruttlAlternativesFaqs} />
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
      <VsCrossLinks currentSlug="ruttl" />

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
          { name: "Ruttl alternatives", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={ruttlAlternativesFaqs} />
    </div>
  );
}
