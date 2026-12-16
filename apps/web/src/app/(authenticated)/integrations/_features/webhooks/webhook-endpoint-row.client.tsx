"use client";

import { getWebhookEndpointSummary } from "@/app/_domains/webhooks/_helpers/get-webhook-endpoint-summary";
import type { ListWebhookEndpointsOutput } from "@/app/_domains/webhooks/_services/list-webhook-endpoints";
import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { WebhookEndpointBadge } from "./webhook-endpoint-badge";
import { WebhookPayloadVersionBadge } from "./webhook-payload-version-badge";

type WebhookEndpointRowProps = {
  endpoint: ListWebhookEndpointsOutput["endpoints"][number];
};

export function WebhookEndpointRow({ endpoint }: WebhookEndpointRowProps) {
  return (
    <Link
      href={`/integrations/webhooks/${endpoint.id}` as Route}
      className="group flex items-center gap-3 py-3"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <code className="truncate text-sm">{endpoint.url}</code>
        <span className="truncate text-xs text-muted-foreground">
          {getWebhookEndpointSummary(endpoint)}
        </span>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
        <WebhookPayloadVersionBadge payloadVersion={endpoint.payloadVersion} />
        <WebhookEndpointBadge health={endpoint.health.kind} />
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
