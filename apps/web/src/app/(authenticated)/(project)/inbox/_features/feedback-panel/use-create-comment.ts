import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type UseCreateCommentOptions = {
  feedbackId: string;
  onCreated: () => void;
};

export function useCreateComment({
  feedbackId,
  onCreated,
}: UseCreateCommentOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.feedback.createComment.mutationOptions({
      onSuccess: async () => {
        onCreated();
        // A Reply can start or end Awaiting reply, which the board shows.
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.getConversation.queryKey({
                feedbackId,
              }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.list.pathKey(),
          }),
          // The sidebar badge and the Archive tab show it too.
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.countToHandle.pathKey(),
          }),
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.listArchived.pathKey(),
          }),
        ]);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to post the comment.");
      },
    }),
  );
}
