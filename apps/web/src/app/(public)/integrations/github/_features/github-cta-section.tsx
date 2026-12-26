import { IntegrationCta } from "../../_components/integration-cta";

export function GithubCtaSection() {
  return (
    <IntegrationCta
      title="Connect client feedback to your GitHub workflow"
      docsHref="/docs/integrations/github"
      docsLabel="Read the setup guide"
      pricingLabel="Start a free trial"
    >
      Same repo, same issues, same labels. The integration plugs into the
      workflow your team already uses.
    </IntegrationCta>
  );
}
