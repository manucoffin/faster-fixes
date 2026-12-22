import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type UseRemoveAttachmentOptions = {
  feedbackId: string;
  onRemoved: () => void;
};

export function useRemoveAttachment({
  feedbackId,
  onRemoved,
}: UseRemoveAttachmentOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.feedback.deleteAttachment.mutationOptions({
      onSuccess: async () => {
        onRemoved();
        // The file leaves its bubble and the Activity gains its line.
        await queryClient.invalidateQueries({
          queryKey:
            trpc.authenticated.projects.feedback.getConversation.queryKey({
              feedbackId,
            }),
        });
      },
      onError: (error) => {
        toast.error(error.message || "Failed to remove the file.");
      },
    }),
  );
}
