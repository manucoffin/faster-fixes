import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { GetRecordingPlaybackOutput } from "../../_services/get-recording-playback";

/**
 * "Retry" and "Transcribe": asks for a transcript, shows it pending at once
 * and reads the playback again. The transcript itself shows at a later load:
 * nothing polls.
 */
export function useRequestFeedbackTranscript(feedbackId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const playbackQueryKey =
    trpc.authenticated.projects.feedback.getRecordingPlayback.queryKey({
      feedbackId,
    });

  return useMutation(
    trpc.authenticated.projects.feedback.requestTranscript.mutationOptions({
      onSuccess: async () => {
        queryClient.setQueryData(
          playbackQueryKey,
          (old: GetRecordingPlaybackOutput | undefined) =>
            old && { ...old, transcript: { state: "pending" as const } },
        );
        await queryClient.invalidateQueries({ queryKey: playbackQueryKey });
      },
      onError: (error) => {
        toast.error(error.message || "Failed to request a transcript.");
      },
    }),
  );
}
