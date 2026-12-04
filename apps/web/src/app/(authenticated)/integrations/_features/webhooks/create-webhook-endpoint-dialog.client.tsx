"use client";

import {
  CreateWebhookEndpointSchema,
  type CreateWebhookEndpointInput,
} from "@/app/_domains/webhooks/_services/create-webhook-endpoint.schema";
import type { CreateWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/create-webhook-endpoint";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Form } from "@workspace/ui/components/form";
import { Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { WebhookEndpointFields } from "./webhook-endpoint-fields.client";

const EMPTY_VALUES: CreateWebhookEndpointInput = {
  organizationId: "",
  url: "",
  description: "",
  eventTypes: [],
  coversAllProjects: true,
  projectIds: [],
};

type CreateWebhookEndpointDialogProps = {
  disabled?: boolean;
};

/**
 * "Add endpoint": step one registers the endpoint, step two shows its Signing
 * secret, revealed and copyable.
 */
export function CreateWebhookEndpointDialog({
  disabled,
}: CreateWebhookEndpointDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: activeOrg } = useActiveOrganization();

  const [open, setOpen] = React.useState(false);
  const [created, setCreated] =
    React.useState<CreateWebhookEndpointOutput | null>(null);

  const form = useForm<CreateWebhookEndpointInput>({
    resolver: zodResolver(CreateWebhookEndpointSchema),
    defaultValues: EMPTY_VALUES,
  });

  const createEndpoint = useMutation(
    trpc.authenticated.integrations.webhookEndpoint.create.mutationOptions({
      onSuccess: async (result) => {
        setCreated(result);
        await queryClient.invalidateQueries(
          trpc.authenticated.integrations.webhookEndpoint.list.queryFilter(),
        );
      },
      onError: (error) => {
        // Outside schema validation, the only BAD_REQUEST is a refused URL,
        // whose message is the sentence for the URL field.
        if (error.data?.code === "BAD_REQUEST" && !error.data.zodError) {
          form.setError("url", { message: error.message });
          return;
        }
        toast.error(error.message);
      },
    }),
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      form.reset(EMPTY_VALUES);
      setCreated(null);
      createEndpoint.reset();
    }
    setOpen(next);
  };

  const onSubmit = (values: CreateWebhookEndpointInput) => {
    if (!activeOrg?.id) return;
    createEndpoint.mutate({ ...values, organizationId: activeOrg.id });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}>
          <Plus className="size-4" />
          Add endpoint
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Endpoint added</DialogTitle>
              <DialogDescription>
                Verify the signature of each request with this signing secret.
                You can read it again from the endpoint page.
              </DialogDescription>
            </DialogHeader>

            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-sm font-medium">Signing secret</span>
              <div className="flex items-center gap-2 rounded-md border bg-muted/50 py-1.5 pr-1.5 pl-3">
                <code className="min-w-0 flex-1 font-mono text-sm break-all">
                  {created.signingSecret}
                </code>
                <CopyButton
                  content={created.signingSecret}
                  variant="ghost"
                  size="icon"
                  aria-label="Copy signing secret"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" asChild>
                <Link
                  href={
                    `/integrations/webhooks/${created.endpoint.id}` as Route
                  }
                >
                  Open endpoint
                </Link>
              </Button>
              <Button onClick={() => handleOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add webhook endpoint</DialogTitle>
              <DialogDescription>
                Faster Fixes sends a signed request to this URL for each event
                you choose.
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="flex min-w-0 flex-col gap-6"
              >
                <WebhookEndpointFields disabled={createEndpoint.isPending} />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                    disabled={createEndpoint.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createEndpoint.isPending}>
                    {createEndpoint.isPending ? "Adding..." : "Add endpoint"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
