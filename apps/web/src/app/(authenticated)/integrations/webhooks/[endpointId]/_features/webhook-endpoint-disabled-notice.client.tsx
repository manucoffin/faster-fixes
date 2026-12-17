"use client";

import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { CirclePause } from "lucide-react";
import { useToggleWebhookEndpoint } from "./use-toggle-webhook-endpoint";

type WebhookEndpointDisabledNoticeProps = {
  endpointId: string;
  disabled: NonNullable<GetWebhookEndpointOutput["disabled"]>;
  /** False on a Plan without webhooks, or once payload version 1 has ended. */
  canEnable: boolean;
};

/** Under the header while the endpoint is Disabled, with the way back. */
export function WebhookEndpointDisabledNotice({
  endpointId,
  disabled,
  canEnable,
}: WebhookEndpointDisabledNoticeProps) {
  const { enable, isPending } = useToggleWebhookEndpoint(endpointId);
  const by = getDisabledBy(disabled);
  const on = new Date(disabled.at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <Alert>
      <CirclePause />
      <AlertTitle>
        Disabled {by} on {on}.
      </AlertTitle>
      <AlertDescription>
        {disabled.reason === "payload_version_ended" ? (
          <p>
            Payload version 1 has ended, together with REST API v1. Your
            receiver did not fail. Nothing is sent to this endpoint from now on:
            to keep receiving events, create a version 2 endpoint.
          </p>
        ) : (
          <p>
            Nothing is sent to this endpoint while it is disabled, and events
            from this period are not sent later. You can still send a test event
            to check a fix before enabling it.
          </p>
        )}
        {canEnable && (
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            disabled={isPending}
            onClick={enable}
          >
            Enable endpoint
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

function getDisabledBy({
  cause,
  byTokenName,
}: WebhookEndpointDisabledNoticeProps["disabled"]) {
  if (byTokenName !== null) return `via API by the token ${byTokenName}`;
  return cause === "member" ? "by a member" : "by Faster Fixes";
}
