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
  /** False on a Plan without webhooks. */
  canEnable: boolean;
};

/** Under the header while the endpoint is Disabled, with the way back. */
export function WebhookEndpointDisabledNotice({
  endpointId,
  disabled,
  canEnable,
}: WebhookEndpointDisabledNoticeProps) {
  const { enable, isPending } = useToggleWebhookEndpoint(endpointId);
  const by = disabled.cause === "member" ? "a member" : "Faster Fixes";
  const on = new Date(disabled.at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <Alert>
      <CirclePause />
      <AlertTitle>
        Disabled by {by} on {on}.
      </AlertTitle>
      <AlertDescription>
        <p>
          Nothing is sent to this endpoint while it is disabled, and events from
          this period are not sent later. You can still send a test event to
          check a fix before enabling it.
        </p>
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
