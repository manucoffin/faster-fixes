import type { GetFeedbackDetailOutput } from "@/app/(authenticated)/(project)/inbox/_services/get-feedback-detail";
import type { ListFeedbackOutput } from "@/app/(authenticated)/(project)/inbox/_services/list-feedback";
import type { GetVideoOutput } from "@/app/(authenticated)/(project)/videos/[videoId]/_services/get-video";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQueryClient } from "@tanstack/react-query";

// The fields a Member edits, which the board, the detail Sheet and the Video
// page all carry.
export type EditableFeedback = Pick<
  ListFeedbackOutput[number],
  "id" | "status" | "rank" | "assignee" | "priority" | "dueDate" | "labels"
>;

type FeedbackPatch = <T extends EditableFeedback>(feedback: T) => T;

/** The cached copies of a Project's Feedback, which an edit keeps in step. */
export function useFeedbackCache(projectId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const listQueryKey = trpc.authenticated.projects.feedback.list.queryKey({
    projectId,
  });
  const detailQueryKey =
    trpc.authenticated.projects.feedback.getDetail.queryKey({ projectId });
  const videoQueryKey = trpc.authenticated.projects.video.get.pathKey();
  const queryKeys = [listQueryKey, detailQueryKey, videoQueryKey];

  return {
    readList: () => queryClient.getQueryData<ListFeedbackOutput>(listQueryKey),

    /** Shows an edit at once in every copy, and returns how to undo it. */
    patch: async (patch: FeedbackPatch) => {
      await Promise.all(
        queryKeys.map((queryKey) => queryClient.cancelQueries({ queryKey })),
      );
      const previous = queryKeys.flatMap((queryKey) =>
        queryClient.getQueriesData({ queryKey }),
      );

      queryClient.setQueryData<ListFeedbackOutput>(listQueryKey, (old) =>
        old?.map((feedback) => patch(feedback)),
      );
      queryClient.setQueriesData<GetFeedbackDetailOutput>(
        { queryKey: detailQueryKey },
        (old) => old && patch(old),
      );
      queryClient.setQueriesData<GetVideoOutput>(
        { queryKey: videoQueryKey },
        (old) =>
          old && {
            ...old,
            feedback: old.feedback.map((feedback) => patch(feedback)),
          },
      );

      return () =>
        previous.forEach(([queryKey, data]) =>
          queryClient.setQueryData(queryKey, data),
        );
    },

    invalidate: () =>
      Promise.all(
        queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  };
}
