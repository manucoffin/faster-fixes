import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Refreshes the Organization's Labels and every cached Feedback, of any
 * Project, that shows their name and colour. Settles with the list of Labels:
 * the board refetches behind it.
 */
export function useInvalidateLabels() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return () => {
    for (const queryKey of [
      trpc.authenticated.projects.feedback.list.pathKey(),
      trpc.authenticated.projects.feedback.getDetail.pathKey(),
      trpc.authenticated.projects.video.get.pathKey(),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
    return queryClient.invalidateQueries(
      trpc.authenticated.organization.label.list.queryFilter(),
    );
  };
}
