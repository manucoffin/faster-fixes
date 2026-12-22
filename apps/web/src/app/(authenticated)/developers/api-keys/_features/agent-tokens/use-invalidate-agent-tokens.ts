import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQueryClient } from "@tanstack/react-query";

/** Refreshes the list of API tokens once one of them changes. */
export function useInvalidateAgentTokens(organizationId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({
      queryKey: trpc.authenticated.developers.agentToken.list.queryKey({
        organizationId,
      }),
    });
}
