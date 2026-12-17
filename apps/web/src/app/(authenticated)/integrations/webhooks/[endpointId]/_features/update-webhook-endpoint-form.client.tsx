"use client";

import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import {
  UpdateWebhookEndpointSchema,
  type UpdateWebhookEndpointInput,
} from "@/app/_domains/webhooks/_services/update-webhook-endpoint.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Form } from "@workspace/ui/components/form";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { WebhookEndpointFields } from "../../../_features/webhooks/webhook-endpoint-fields.client";

type UpdateWebhookEndpointFormProps = {
  endpoint: GetWebhookEndpointOutput;
};

/**
 * The destination of an endpoint, with the fields and errors of
 * registration. Saving keeps the Signing secret and the Disabled state.
 */
export function UpdateWebhookEndpointForm({
  endpoint,
}: UpdateWebhookEndpointFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const webhookEndpoint = trpc.authenticated.integrations.webhookEndpoint;

  const form = useForm<UpdateWebhookEndpointInput>({
    resolver: zodResolver(UpdateWebhookEndpointSchema),
    defaultValues: {
      endpointId: endpoint.id,
      url: endpoint.url,
      description: endpoint.description ?? "",
      eventTypes: endpoint.eventTypes,
      coversAllProjects: endpoint.coverage.kind === "all",
      projectIds:
        endpoint.coverage.kind === "projects"
          ? endpoint.coverage.projects.map((project) => project.id)
          : [],
    },
  });

  const updateEndpoint = useMutation(
    webhookEndpoint.update.mutationOptions({
      onSuccess: async (_result, values) => {
        form.reset(values);
        await Promise.all([
          queryClient.invalidateQueries(
            webhookEndpoint.get.queryFilter({ endpointId: endpoint.id }),
          ),
          queryClient.invalidateQueries(webhookEndpoint.list.queryFilter()),
        ]);
        toast.success("Endpoint updated.");
      },
      onError: (error) => {
        // Outside schema validation, the only BAD_REQUEST the form can meet is
        // a refused URL, whose message is the sentence for the URL field: it
        // offers only the types of the endpoint's version.
        if (error.data?.code === "BAD_REQUEST" && !error.data.zodError) {
          form.setError("url", { message: error.message });
          return;
        }
        toast.error(error.message);
      },
    }),
  );

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => updateEndpoint.mutate(values))}
        className="flex min-w-0 flex-col gap-6"
      >
        <WebhookEndpointFields
          payloadVersion={endpoint.payloadVersion}
          disabled={updateEndpoint.isPending}
        />
        <div>
          <Button
            type="submit"
            size="sm"
            disabled={!form.formState.isDirty || updateEndpoint.isPending}
          >
            {updateEndpoint.isPending ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
