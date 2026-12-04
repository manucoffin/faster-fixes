"use client";

import { getWebhookEndpointSummary } from "@/app/_domains/webhooks/_helpers/get-webhook-endpoint-summary";
import type { ListWebhookEndpointsOutput } from "@/app/_domains/webhooks/_services/list-webhook-endpoints";
import { Badge } from "@workspace/ui/components/badge";

type WebhookEndpointRowProps = {
  endpoint: ListWebhookEndpointsOutput["endpoints"][number];
};

export function WebhookEndpointRow({ endpoint }: WebhookEndpointRowProps) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <code className="truncate text-sm">{endpoint.url}</code>
        <span className="truncate text-xs text-muted-foreground">
          {getWebhookEndpointSummary(endpoint)}
        </span>
      </div>
      <Badge variant={endpoint.isDisabled ? "secondary" : "outline"}>
        {endpoint.isDisabled ? "Disabled" : "Active"}
      </Badge>
    </div>
  );
}
