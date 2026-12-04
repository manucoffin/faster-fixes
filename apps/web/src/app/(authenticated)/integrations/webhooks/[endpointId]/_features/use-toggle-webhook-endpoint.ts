"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/**
 * Disables or enables an endpoint, then refreshes its page and the list, so
 * the badge changes in both.
 */
export function useToggleWebhookEndpoint(endpointId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const webhookEndpoint = trpc.authenticated.integrations.webhookEndpoint;

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(
        webhookEndpoint.get.queryFilter({ endpointId }),
      ),
      queryClient.invalidateQueries(webhookEndpoint.list.queryFilter()),
    ]);

  const disable = useMutation(
    webhookEndpoint.disable.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success("Endpoint disabled.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const enable = useMutation(
    webhookEndpoint.enable.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success("Endpoint enabled.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return {
    disable: () => disable.mutate({ endpointId }),
    enable: () => enable.mutate({ endpointId }),
    isPending: disable.isPending || enable.isPending,
  };
}
