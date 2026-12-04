"use client";

import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import { DeleteWebhookEndpointSection } from "./delete-webhook-endpoint-section.client";

type WebhookEndpointSettingsProps = {
  endpoint: GetWebhookEndpointOutput;
};

/**
 * The Settings tab. The edit form and the Signing secret arrive as sections
 * of their own, above "Delete endpoint".
 */
export function WebhookEndpointSettings({
  endpoint,
}: WebhookEndpointSettingsProps) {
  return (
    <div className="flex flex-col">
      <SettingsSection
        title="Destination"
        description="Where requests are sent, and what triggers them."
      >
        <dl className="grid gap-4 text-sm">
          <div className="flex flex-col gap-1">
            <dt className="font-medium">Endpoint URL</dt>
            <dd className="font-mono break-all text-muted-foreground">
              {endpoint.url}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-medium">Events</dt>
            <dd className="flex flex-wrap gap-x-3 gap-y-1">
              {endpoint.eventTypes.map((type) => (
                <code key={type} className="text-xs text-muted-foreground">
                  {type}
                </code>
              ))}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-medium">Projects</dt>
            <dd className="text-muted-foreground">
              {getCoverageLabel(endpoint.coverage)}
            </dd>
          </div>
        </dl>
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

function getCoverageLabel(coverage: GetWebhookEndpointOutput["coverage"]) {
  if (coverage.kind === "all") {
    return "All projects, including projects created later.";
  }
  if (coverage.kind === "none") return "None. This endpoint receives nothing.";
  return coverage.projects.map((project) => project.name).join(", ");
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
