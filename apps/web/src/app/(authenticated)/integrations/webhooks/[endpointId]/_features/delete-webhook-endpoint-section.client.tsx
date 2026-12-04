"use client";

import { Button } from "@workspace/ui/components/button";
import { useState } from "react";
import { DeleteWebhookEndpointDialog } from "./delete-webhook-endpoint-dialog.client";

type DeleteWebhookEndpointSectionProps = {
  endpointId: string;
  url: string;
};

export function DeleteWebhookEndpointSection({
  endpointId,
  url,
}: DeleteWebhookEndpointSectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="destructive" onClick={() => setIsOpen(true)}>
        Delete endpoint
      </Button>
      <DeleteWebhookEndpointDialog
        endpointId={endpointId}
        url={url}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
