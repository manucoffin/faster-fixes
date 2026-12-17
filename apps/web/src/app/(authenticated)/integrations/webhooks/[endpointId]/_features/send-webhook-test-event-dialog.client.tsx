"use client";

import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Send } from "lucide-react";
import { SendWebhookTestEventContent } from "../../../_features/webhooks/send-webhook-test-event-content.client";

type SendWebhookTestEventButtonProps = {
  /** Why a test event cannot be sent, null when it can. */
  unavailableReason: string | null;
  onClick: () => void;
  variant?: "default" | "outline";
};

/** "Send test event", disabled with its reason on hover when unavailable. */
export function SendWebhookTestEventButton({
  unavailableReason,
  onClick,
  variant = "outline",
}: SendWebhookTestEventButtonProps) {
  if (unavailableReason) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span, since a disabled button fires no hover event. */}
          <span tabIndex={0}>
            <Button variant={variant} disabled>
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
    <Button variant={variant} onClick={onClick}>
      <Send className="size-4" />
      Send test event
    </Button>
  );
}

type SendWebhookTestEventDialogProps = {
  endpointId: string;
  payloadVersion: number;
  eventTypes: WebhookEventType[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * The "Send test event" dialog, controlled by its opener so that it outlives
 * the button that opened it (the empty log disappears once the test Delivery
 * is listed).
 */
export function SendWebhookTestEventDialog({
  endpointId,
  payloadVersion,
  eventTypes,
  open,
  onOpenChange,
}: SendWebhookTestEventDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
          payloadVersion={payloadVersion}
          eventTypes={eventTypes}
        />
      </DialogContent>
    </Dialog>
  );
}
