import { IntegrationCta } from "../../_components/integration-cta";

export function JiraCtaSection() {
  return (
    <IntegrationCta
      title="One less integration for your Jira admin to maintain"
      docsHref="/docs/integrations/jira"
      pricingLabel="See pricing"
    >
      Connect once, then leave it alone. No workflow mapping to keep up to date.
    </IntegrationCta>
  );
}
