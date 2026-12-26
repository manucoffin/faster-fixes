import { IntegrationCta } from "../../_components/integration-cta";

export function SlackCtaSection() {
  return (
    <IntegrationCta
      title="Bring client feedback into your Slack workspace"
      docsHref="/docs/integrations/slack"
      pricingLabel="View pricing"
    >
      Install once, pick a channel per project, and let every report land where
      your team already works.
    </IntegrationCta>
  );
}
