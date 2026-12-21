import { describeUnsentInvite } from "@/app/(authenticated)/(project)/reviewers/_helpers/describe-unsent-invite";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type UseSendReviewerInviteOptions = {
  projectId: string;
  email: string | null;
};

export function useSendReviewerInvite({
  projectId,
  email,
}: UseSendReviewerInviteOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.authenticated.projects.reviewer.sendInvite.mutationOptions({
      onSuccess: async (result) => {
        if (!result.sent) {
          // The Email ceiling never refuses the action: nothing left, and the
          // Member needs to know why.
          toast.warning(describeUnsentInvite(result));
          return;
        }
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        toast.success(`Invite sent to ${email}.`);
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );
}
