"use client";

import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { MoreHorizontal, Pause, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { DeleteWebhookEndpointDialog } from "./delete-webhook-endpoint-dialog.client";
import { useToggleWebhookEndpoint } from "./use-toggle-webhook-endpoint";

type WebhookEndpointMenuProps = {
  endpointId: string;
  url: string;
  isDisabled: boolean;
  /** False on a Plan without webhooks, which allows deletion only. */
  canToggle: boolean;
};

/** The header menu: disable or enable, and delete. */
export function WebhookEndpointMenu({
  endpointId,
  url,
  isDisabled,
  canToggle,
}: WebhookEndpointMenuProps) {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const { disable, enable, isPending } = useToggleWebhookEndpoint(endpointId);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Endpoint actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canToggle &&
            (isDisabled ? (
              <DropdownMenuItem disabled={isPending} onSelect={enable}>
                <Play className="size-4" />
                Enable endpoint
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled={isPending} onSelect={disable}>
                <Pause className="size-4" />
                Disable endpoint
              </DropdownMenuItem>
            ))}
          {canToggle && <DropdownMenuSeparator />}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setIsDeleteOpen(true)}
          >
            <Trash2 className="size-4" />
            Delete endpoint
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteWebhookEndpointDialog
        endpointId={endpointId}
        url={url}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      />
    </>
  );
}
