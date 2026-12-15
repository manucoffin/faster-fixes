import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type UseDeleteCommentOptions = {
  feedbackId: string;
};

export function useDeleteComment({ feedbackId }: UseDeleteCommentOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.feedback.deleteComment.mutationOptions({
      onSuccess: async () => {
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
        toast.error(error.message || "Failed to delete the comment.");
      },
    }),
  );
}
