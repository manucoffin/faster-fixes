"use client";

import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import { DeleteWebhookEndpointSection } from "./delete-webhook-endpoint-section.client";
import { UpdateWebhookEndpointForm } from "./update-webhook-endpoint-form.client";
import { WebhookEndpointDestination } from "./webhook-endpoint-destination";
import { WebhookSigningSecretSection } from "./webhook-signing-secret-section.client";

type WebhookEndpointSettingsProps = {
  endpoint: GetWebhookEndpointOutput;
};

/** The Settings tab: destination, Signing secret and deletion. */
export function WebhookEndpointSettings({
  endpoint,
}: WebhookEndpointSettingsProps) {
  return (
    <div className="flex flex-col">
      <SettingsSection
        title="Destination"
        description="Where requests are sent, and what triggers them."
      >
        {endpoint.hasWebhooksFeature ? (
          <UpdateWebhookEndpointForm endpoint={endpoint} />
        ) : (
          <WebhookEndpointDestination endpoint={endpoint} />
        )}
      </SettingsSection>
      <SettingsSection
        title="Signing secret"
        description="Verify the signature of each request with this secret."
      >
        <WebhookSigningSecretSection
          endpointId={endpoint.id}
          signingSecret={endpoint.signingSecret}
          hasWebhooksFeature={endpoint.hasWebhooksFeature}
          isConfigured={endpoint.isConfigured}
        />
      </SettingsSection>
      <SettingsSection
        title="Delete endpoint"
        description="Removes the endpoint and its delivery history."
      >
        <DeleteWebhookEndpointSection
          endpointId={endpoint.id}
          url={endpoint.url}
        />
      </SettingsSection>
    </div>
  );
}

type SettingsSectionProps = {
  title: string;
  description: string;
  children: React.ReactNode;
};

function SettingsSection({
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section className="grid gap-4 border-b py-6 last:border-b-0 md:grid-cols-[16rem_1fr]">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="max-w-lg min-w-0">{children}</div>
    </section>
  );
}
