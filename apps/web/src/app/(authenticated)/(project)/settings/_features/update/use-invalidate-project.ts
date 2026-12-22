import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQueryClient } from "@tanstack/react-query";

/** Refreshes every read of a Project once one of its settings forms is saved. */
export function useInvalidateProject(projectId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries(
        trpc.authenticated.projects.get.queryOptions({ projectId }),
      ),
      queryClient.invalidateQueries({
        queryKey: trpc.authenticated.projects.list.queryKey(),
      }),
      // The Shared review confirmation warns while an Open origin is listed.
      queryClient.invalidateQueries(
        trpc.authenticated.projects.reviewerSettings.get.queryOptions({
          projectId,
        }),
      ),
    ]);
}
