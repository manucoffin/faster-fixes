import type { GetFeedbackDetailOutput } from "@/app/(authenticated)/(project)/inbox/_services/get-feedback-detail";
import { formatNarratedRecordingLabel } from "@/app/_domains/feedback/_helpers/get-feedback-title";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

// What the refetch will answer: a removed narrated Recording leaves its form,
// and a note-less Feedback loses its first sentence and duration with it.
function withoutRecording(f: GetFeedbackDetailOutput): GetFeedbackDetailOutput {
  const isNarrated = f.recording?.form === "narrated";
  return {
    ...f,
    recording: null,
    narratedRecordingRemoved: isNarrated,
    ...(isNarrated && f.titleSource !== "note"
      ? {
          description: formatNarratedRecordingLabel(null),
          titleSource: "label",
        }
      : {}),
  };
}

type UseDeleteFeedbackRecordingOptions = {
  projectId: string;
  onDeleted: () => void;
};

export function useDeleteFeedbackRecording({
  projectId,
  onDeleted,
}: UseDeleteFeedbackRecordingOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.feedback.deleteRecording.mutationOptions({
      onSuccess: async (_result, { feedbackId }) => {
        onDeleted();
        const detailQueryKey =
          trpc.authenticated.projects.feedback.getDetail.queryKey({
            projectId,
            feedbackId,
          });
        // The row leaves the detail panel at once rather than after the refetch.
        queryClient.setQueryData<GetFeedbackDetailOutput>(
          detailQueryKey,
          (old) => old && withoutRecording(old),
        );
        queryClient.removeQueries({
          queryKey: ["recording-events", feedbackId],
        });
        queryClient.removeQueries({
          queryKey:
            trpc.authenticated.projects.feedback.getRecordingPlayback.queryKey({
              feedbackId,
            }),
        });
        toast.success("Recording removed.");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: detailQueryKey }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.list.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.listArchived.queryKey({
                projectId,
              }),
          }),
        ]);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to remove recording.");
      },
    }),
  );
}
