"use client";

import { getWebhookRedeliveryRefusalMessage } from "@/app/_domains/webhooks/_helpers/get-webhook-redelivery-refusal-message";
import type { WebhookRedeliveryRefusal } from "@/app/_domains/webhooks/_types/webhook-redelivery-refusal";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { AlertCircle, RotateCw } from "lucide-react";
import { WebhookDeliveryResponse } from "../../../_features/webhooks/webhook-delivery-response";

type RedeliverWebhookDeliveryButtonProps = {
  endpointId: string;
  deliveryId: string;
  /** Why the Delivery cannot be redelivered, as its read says, null when it can. */
  refusal: WebhookRedeliveryRefusal | null;
  /** Why the endpoint's actions are unavailable (Plan, encryption key), null when they are not. */
  actionUnavailableReason: string | null;
};

/**
 * "Redeliver" on an open Delivery: one manual Attempt at once, then its
 * result in place. The Delivery, the log and the endpoint are refetched after,
 * since the Attempt may change all three, health included.
 */
export function RedeliverWebhookDeliveryButton({
  endpointId,
  deliveryId,
  refusal,
  actionUnavailableReason,
}: RedeliverWebhookDeliveryButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const webhookEndpoint = trpc.authenticated.integrations.webhookEndpoint;

  const redeliver = useMutation(
    webhookEndpoint.redeliverDelivery.mutationOptions({
      // A refusal also means the page is stale: refetch so the button says why.
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries(
            webhookEndpoint.getDelivery.queryFilter({ endpointId, deliveryId }),
          ),
          queryClient.invalidateQueries(
            webhookEndpoint.listDeliveries.infiniteQueryFilter({ endpointId }),
          ),
          queryClient.invalidateQueries(
            webhookEndpoint.get.queryFilter({ endpointId }),
          ),
          queryClient.invalidateQueries(webhookEndpoint.list.queryFilter()),
        ]),
    }),
  );
  const result = redeliver.data;
  const unavailableReason =
    actionUnavailableReason ??
    (refusal ? getWebhookRedeliveryRefusalMessage(refusal) : null);

  return (
    <div className="flex flex-col items-end gap-2">
      {unavailableReason ? (
        <Tooltip>
          <TooltipTrigger asChild>
            {/* A span, since a disabled button fires no hover event. */}
            <span tabIndex={0}>
              <Button variant="outline" size="sm" disabled>
                <RotateCw />
                Redeliver
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">
            {unavailableReason}
          </TooltipContent>
        </Tooltip>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={redeliver.isPending}
          onClick={() => redeliver.mutate({ endpointId, deliveryId })}
        >
          <RotateCw
            className={redeliver.isPending ? "animate-spin" : undefined}
          />
          {redeliver.isPending ? "Redelivering..." : "Redeliver"}
        </Button>
      )}

      {redeliver.isError && (
        <Alert variant="destructive" className="max-w-sm">
          <AlertCircle />
          <AlertDescription>
            {getErrorMessage(redeliver.error)}
          </AlertDescription>
        </Alert>
      )}

      {result && (
        <div
          className="flex max-w-sm flex-col items-end gap-1 text-xs"
          aria-live="polite"
        >
          <span className="flex items-center gap-2">
            <span className="text-muted-foreground">Redelivered</span>
            <WebhookDeliveryResponse
              responseStatus={result.statusCode}
              durationMs={result.durationMs}
            />
          </span>
          {result.failureReason && (
            <p className="text-right text-muted-foreground">
              {result.failureReason}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
