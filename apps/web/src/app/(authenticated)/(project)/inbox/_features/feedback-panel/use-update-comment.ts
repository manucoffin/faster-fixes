import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type UseUpdateCommentOptions = {
  feedbackId: string;
  onUpdated: () => void;
};

export function useUpdateComment({
  feedbackId,
  onUpdated,
}: UseUpdateCommentOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.feedback.updateComment.mutationOptions({
      onSuccess: async () => {
        onUpdated();
        await queryClient.invalidateQueries({
          queryKey:
            trpc.authenticated.projects.feedback.getConversation.queryKey({
              feedbackId,
            }),
        });
      },
      onError: (error) => {
        toast.error(error.message || "Failed to save the comment.");
      },
    }),
  );
}
