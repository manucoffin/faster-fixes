"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

/**
 * Reveals, rotates and expires an endpoint's Signing secret. Holds the plain
 * value in component state only, never in the query cache.
 */
export function useWebhookSigningSecret(endpointId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const webhookEndpoint = trpc.authenticated.integrations.webhookEndpoint;
  const [value, setValue] = useState<string | null>(null);
  const [rotationCount, setRotationCount] = useState(0);

  const refreshEndpoint = () =>
    queryClient.invalidateQueries(
      webhookEndpoint.get.queryFilter({ endpointId }),
    );

  const reveal = useMutation(
    webhookEndpoint.revealSigningSecret.mutationOptions({
      onSuccess: ({ signingSecret }) => setValue(signingSecret),
      onError: (error) => toast.error(error.message),
    }),
  );
  const rotate = useMutation(
    webhookEndpoint.rotateSigningSecret.mutationOptions({
      onSuccess: async ({ signingSecret }) => {
        setValue(signingSecret);
        setRotationCount((count) => count + 1);
        await refreshEndpoint();
        toast.success("Signing secret rotated.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const expire = useMutation(
    webhookEndpoint.expireSigningSecret.mutationOptions({
      onSuccess: async () => {
        await refreshEndpoint();
        toast.success("Previous signing secret expired.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  // onError already toasts: the callers only learn whether it worked.
  const settled = <T>(promise: Promise<T>) =>
    promise.then(
      (result) => result,
      () => null,
    );

  return {
    value,
    /** The plain value, or null when refused. */
    reveal: async () =>
      (await settled(reveal.mutateAsync({ endpointId })))?.signingSecret ??
      null,
    isRevealing: reveal.isPending,
    /** Whether the rotation went through. */
    rotate: async () =>
      (await settled(rotate.mutateAsync({ endpointId }))) !== null,
    isRotating: rotate.isPending,
    /** Bumps on each rotation, so the masked secret remounts revealed. */
    rotationCount,
    /** Whether the previous secret was expired. */
    expire: async () =>
      (await settled(expire.mutateAsync({ endpointId }))) !== null,
    isExpiring: expire.isPending,
  };
}
