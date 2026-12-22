"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { toast } from "sonner";
import { useInvalidateAgentTokens } from "./use-invalidate-agent-tokens";

type DeleteAgentTokenDialogContentProps = {
  organizationId: string;
  tokenId: string;
  tokenName: string;
  onCloseAutoFocus: () => void;
};

export function DeleteAgentTokenDialogContent({
  organizationId,
  tokenId,
  tokenName,
  onCloseAutoFocus,
}: DeleteAgentTokenDialogContentProps) {
  const trpc = useTRPC();
  const invalidateTokens = useInvalidateAgentTokens(organizationId);

  const deleteToken = useMutation(
    trpc.authenticated.developers.agentToken.delete.mutationOptions({
      onSuccess: async () => {
        await invalidateTokens();
        toast.success("API key deleted.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete API key?</AlertDialogTitle>
        <AlertDialogDescription>
          <span className="font-medium">{tokenName}</span> will be permanently
          deleted, and anything using it will lose access. This action cannot be
          undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={() => deleteToken.mutate({ organizationId, tokenId })}
          variant="destructive"
        >
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
