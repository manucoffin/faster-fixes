"use client";

import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Send } from "lucide-react";
import { SendWebhookTestEventContent } from "../../../_features/webhooks/send-webhook-test-event-content.client";

type SendWebhookTestEventDialogProps = {
  endpointId: string;
  eventTypes: WebhookEventType[];
  /** Why a test event cannot be sent, null when it can. */
  unavailableReason: string | null;
};

/** "Send test event" in the endpoint header, and its dialog. */
export function SendWebhookTestEventDialog({
  endpointId,
  eventTypes,
  unavailableReason,
}: SendWebhookTestEventDialogProps) {
  if (unavailableReason) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span, since a disabled button fires no hover event. */}
          <span tabIndex={0}>
            <Button variant="outline" disabled>
              <Send className="size-4" />
              Send test event
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {unavailableReason}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Send className="size-4" />
          Send test event
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send test event</DialogTitle>
          <DialogDescription>
            Sends a signed sample event, in the real shape, with an id that
            starts with <code>evt_test_</code>. It does not count toward the
            endpoint&apos;s health.
          </DialogDescription>
        </DialogHeader>
        <SendWebhookTestEventContent
          endpointId={endpointId}
          eventTypes={eventTypes}
        />
      </DialogContent>
    </Dialog>
  );
}
