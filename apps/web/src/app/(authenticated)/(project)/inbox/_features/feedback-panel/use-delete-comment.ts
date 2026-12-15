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
        await queryClient.invalidateQueries({
          queryKey:
            trpc.authenticated.projects.feedback.getConversation.queryKey({
              feedbackId,
            }),
        });
      },
      onError: (error) => {
        toast.error(error.message || "Failed to delete the comment.");
      },
    }),
  );
}
