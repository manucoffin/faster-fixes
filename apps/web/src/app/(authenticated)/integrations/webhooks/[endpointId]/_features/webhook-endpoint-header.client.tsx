"use client";

import { getWebhookEndpointSummary } from "@/app/_domains/webhooks/_helpers/get-webhook-endpoint-summary";
import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { CircleOff } from "lucide-react";
import { WebhookEndpointBadge } from "../../../_features/webhooks/webhook-endpoint-badge";
import { WebhookEndpointMenu } from "./webhook-endpoint-menu.client";

type WebhookEndpointHeaderProps = {
  endpoint: GetWebhookEndpointOutput;
};

/**
 * URL, badge, description and coverage, with the menu on the right.
 * "Send test event" joins it there.
 */
export function WebhookEndpointHeader({
  endpoint,
}: WebhookEndpointHeaderProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="min-w-0 truncate font-mono text-lg font-medium">
              {endpoint.url}
            </h1>
            <WebhookEndpointBadge isDisabled={endpoint.isDisabled} />
          </div>
          {endpoint.description && (
            <p className="text-sm">{endpoint.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {getWebhookEndpointSummary(endpoint)}
          </p>
        </div>
        <WebhookEndpointMenu endpointId={endpoint.id} url={endpoint.url} />
      </div>

      {endpoint.coverage.kind === "none" && (
        <Alert>
          <CircleOff />
          <AlertTitle>This endpoint receives nothing</AlertTitle>
          <AlertDescription>
            The projects it covered were deleted. Choose projects again, or
            cover all projects, in Settings.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
