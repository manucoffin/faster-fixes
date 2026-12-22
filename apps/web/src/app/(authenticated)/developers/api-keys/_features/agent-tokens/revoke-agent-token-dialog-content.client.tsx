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

type RevokeAgentTokenDialogContentProps = {
  organizationId: string;
  tokenId: string;
  tokenName: string;
  onCloseAutoFocus: () => void;
};

export function RevokeAgentTokenDialogContent({
  organizationId,
  tokenId,
  tokenName,
  onCloseAutoFocus,
}: RevokeAgentTokenDialogContentProps) {
  const trpc = useTRPC();
  const invalidateTokens = useInvalidateAgentTokens(organizationId);

  const revokeToken = useMutation(
    trpc.authenticated.developers.agentToken.revoke.mutationOptions({
      onSuccess: async () => {
        await invalidateTokens();
        toast.success("API key revoked.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>Revoke API key?</AlertDialogTitle>
        <AlertDialogDescription>
          <span className="font-medium">{tokenName}</span> will stop working
          immediately. Anything using it will lose access.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={() => revokeToken.mutate({ organizationId, tokenId })}
          variant="destructive"
        >
          Revoke
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
