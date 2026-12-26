import { SITE_META_DESCRIPTION, SITE_NAME } from "@/app/_constants/seo";
import { PLAN_PRICES, SubscriptionPlanName } from "@/app/_domains/subscription";
import { getAppUrl } from "@/utils/url/get-app-url";
import type { SoftwareApplication, WithContext } from "schema-dts";
import { JsonLd } from "@/app/_components/seo/json-ld";

export function SoftwareApplicationSchema() {
  const appUrl = getAppUrl();

  const jsonLd: WithContext<SoftwareApplication> = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${appUrl}#software`,
    name: SITE_NAME,
    description: SITE_META_DESCRIPTION,
    url: appUrl,
    applicationCategory: "DeveloperApplication",
    applicationSubCategory: "Feedback widget",
    operatingSystem: "Web",
    inLanguage: "en-US",
    offers: [
      SubscriptionPlanName.Free,
      SubscriptionPlanName.Pro,
      SubscriptionPlanName.Agency,
    ].map((name) => ({
      "@type": "Offer",
      name,
      price: PLAN_PRICES[name],
      priceCurrency: "USD",
      url: `${appUrl}/pricing`,
    })),
    publisher: {
      "@id": `${appUrl}#organization`,
    },
    featureList: [
      "Visual feedback widget for any website, as a script tag or a React embed",
      "Automatic context capture (screenshot, URL, DOM selector, React component tree on React sites, console logs, network requests)",
      "Replay of the last minute on the page before each feedback",
      "Structured markdown bug reports for AI coding agents",
      "MCP server integration for Claude Code, Cursor, Windsurf",
      "GitHub issue sync",
      "Shareable client links with no account required",
    ],
  };

  return <JsonLd data={jsonLd} />;
}
