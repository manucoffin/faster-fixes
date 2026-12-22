"use client";

import type { ListWebhookEndpointsOutput } from "@/app/_domains/webhooks/_services/list-webhook-endpoints";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";
import { CreateWebhookEndpointDialog } from "./create-webhook-endpoint-dialog.client";

type WebhookEndpointListActionProps = {
  list: ListWebhookEndpointsOutput;
};

/**
 * Under the list: "Add endpoint", or in its place the upgrade prompt on a
 * Plan without webhooks, or the variable to set while the key is missing.
 */
export function WebhookEndpointListAction({
  list,
}: WebhookEndpointListActionProps) {
  if (!list.hasWebhooksFeature) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">
          Webhooks are available on Pro and Agency.
        </p>
        <Button asChild>
          <Link href="/organization/billing">Upgrade</Link>
        </Button>
      </div>
    );
  }

  if (!list.isConfigured) {
    return (
      <p className="text-sm text-muted-foreground">
        Webhooks are not configured on this instance. Set{" "}
        <code className="font-mono text-xs">
          WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY
        </code>{" "}
        to add endpoints.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <CreateWebhookEndpointDialog disabled={!list.canAddEndpoint} />
      {!list.canAddEndpoint && (
        <p className="text-sm text-muted-foreground">
          This organization has the maximum number of webhook endpoints. Delete
          one before adding another.
        </p>
      )}
    </div>
  );
}
