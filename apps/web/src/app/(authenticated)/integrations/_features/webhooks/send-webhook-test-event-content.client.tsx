"use client";

import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { AlertCircle } from "lucide-react";
import { useState } from "react";
import { WebhookDeliveryResponse } from "./webhook-delivery-response";
import { getWebhookEventTypeOptions } from "./webhook-event-type-options";

type SendWebhookTestEventContentProps = {
  endpointId: string;
  /** The endpoint's: only the types of its catalogue are offered. */
  payloadVersion: number;
  /** The types the endpoint is registered for: the first is preselected. */
  eventTypes: WebhookEventType[];
};

/**
 * The type picker, "Send test event" and the result in place: the response
 * code and duration, or the failure sentence. Stays usable to send another.
 */
export function SendWebhookTestEventContent({
  endpointId,
  payloadVersion,
  eventTypes,
}: SendWebhookTestEventContentProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = getWebhookEventTypeOptions(payloadVersion);
  const [type, setType] = useState<WebhookEventType | undefined>(
    eventTypes[0] ?? options[0]?.value,
  );

  const sendTestEvent = useMutation(
    trpc.authenticated.integrations.webhookEndpoint.sendTestEvent.mutationOptions(
      {
        // On settle: a send that failed may still have stored its Delivery.
        onSettled: () =>
          queryClient.invalidateQueries(
            trpc.authenticated.integrations.webhookEndpoint.listDeliveries.pathFilter(),
          ),
      },
    ),
  );
  const result = sendTestEvent.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`webhook-test-event-type-${endpointId}`}>Event</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={type}
            onValueChange={(value) => {
              const option = options.find(
                (candidate) => candidate.value === value,
              );
              if (option) setType(option.value);
            }}
            disabled={sendTestEvent.isPending}
          >
            <SelectTrigger
              id={`webhook-test-event-type-${endpointId}`}
              className="min-w-56 flex-1"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                  <code className="text-xs text-muted-foreground">
                    {option.value}
                  </code>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={sendTestEvent.isPending || type === undefined}
            onClick={() => {
              if (type) sendTestEvent.mutate({ endpointId, type });
            }}
          >
            {sendTestEvent.isPending ? "Sending..." : "Send test event"}
          </Button>
        </div>
      </div>

      {sendTestEvent.isError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            {getErrorMessage(sendTestEvent.error)}
          </AlertDescription>
        </Alert>
      )}

      {result && (
        <div
          className="flex flex-col gap-1.5 rounded-md border p-3 text-sm"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Response</span>
            <WebhookDeliveryResponse
              responseStatus={result.statusCode}
              durationMs={result.durationMs}
            />
          </div>
          {result.failureReason && (
            <p className="text-muted-foreground">{result.failureReason}</p>
          )}
        </div>
      )}
    </div>
  );
}
