"use client";

import { getWebhookEndpointSummary } from "@/app/_domains/webhooks/_helpers/get-webhook-endpoint-summary";
import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { CircleOff, CirclePause } from "lucide-react";
import { useState } from "react";
import { getWebhookActionUnavailableReason } from "../_helpers/get-webhook-action-unavailable-reason";
import { WebhookEndpointBadge } from "../../../_features/webhooks/webhook-endpoint-badge";
import { WebhookPayloadVersionBadge } from "../../../_features/webhooks/webhook-payload-version-badge";
import { WebhookEndpointDisabledNotice } from "./webhook-endpoint-disabled-notice.client";
import { WebhookEndpointFailingNotice } from "./webhook-endpoint-failing-notice";
import {
  SendWebhookTestEventButton,
  SendWebhookTestEventDialog,
} from "./send-webhook-test-event-dialog.client";
import { WebhookEndpointMenu } from "./webhook-endpoint-menu.client";
import { WebhookPayloadVersion1Notice } from "./webhook-payload-version-1-notice";

type WebhookEndpointHeaderProps = {
  endpoint: GetWebhookEndpointOutput;
};

/**
 * URL, badge, description and coverage, with the menu on the right, then
 * the notices.
 */
export function WebhookEndpointHeader({
  endpoint,
}: WebhookEndpointHeaderProps) {
  const [isTestEventOpen, setTestEventOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="min-w-0 truncate font-mono text-lg font-medium">
              {endpoint.url}
            </h1>
            <WebhookPayloadVersionBadge
              payloadVersion={endpoint.payloadVersion}
            />
            <WebhookEndpointBadge health={endpoint.health.kind} />
          </div>
          {endpoint.description && (
            <p className="text-sm">{endpoint.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {getWebhookEndpointSummary(endpoint)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SendWebhookTestEventButton
            unavailableReason={getWebhookActionUnavailableReason(endpoint)}
            onClick={() => setTestEventOpen(true)}
          />
          <SendWebhookTestEventDialog
            endpointId={endpoint.id}
            payloadVersion={endpoint.payloadVersion}
            eventTypes={endpoint.eventTypes}
            open={isTestEventOpen}
            onOpenChange={setTestEventOpen}
          />
          <WebhookEndpointMenu
            endpointId={endpoint.id}
            url={endpoint.url}
            isDisabled={endpoint.health.kind === "disabled"}
            canToggle={
              endpoint.hasWebhooksFeature &&
              (endpoint.health.kind !== "disabled" || endpoint.canBeEnabled)
            }
          />
        </div>
      </div>

      {endpoint.disabled && (
        <WebhookEndpointDisabledNotice
          endpointId={endpoint.id}
          disabled={endpoint.disabled}
          canEnable={endpoint.hasWebhooksFeature && endpoint.canBeEnabled}
        />
      )}

      {/* Once ended, the Disabled notice gives the reason instead. */}
      {endpoint.payloadVersion === 1 && endpoint.canBeEnabled && (
        <WebhookPayloadVersion1Notice />
      )}

      {endpoint.health.kind === "failing" && (
        <WebhookEndpointFailingNotice health={endpoint.health} />
      )}

      {!endpoint.hasWebhooksFeature && (
        <Alert>
          <CirclePause />
          <AlertTitle>This endpoint receives nothing on this plan.</AlertTitle>
          <AlertDescription>
            It is kept as it is, and receives events again once the plan
            includes webhooks. You can read it, reveal its signing secret and
            delete it.
          </AlertDescription>
        </Alert>
      )}

      {endpoint.coverage.kind === "none" && endpoint.hasWebhooksFeature && (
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
