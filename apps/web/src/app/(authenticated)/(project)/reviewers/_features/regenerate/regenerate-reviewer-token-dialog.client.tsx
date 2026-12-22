"use client";

import { describeUnsentInvite } from "@/app/(authenticated)/(project)/reviewers/_helpers/describe-unsent-invite";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import * as React from "react";
import { toast } from "sonner";

type RegenerateReviewerTokenDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  email: string | null;
  emailsStopped: boolean;
  /** Their browser made their token on an Open origin, and nobody replaced it. */
  browserHeldToken: boolean;
  onRegenerated: (shareUrl: string) => void;
  onCloseAutoFocus: () => void;
};

export function RegenerateReviewerTokenDialog({
  open,
  onOpenChange,
  projectId,
  reviewerId,
  reviewerName,
  email,
  emailsStopped,
  browserHeldToken,
  onRegenerated,
  onCloseAutoFocus,
}: RegenerateReviewerTokenDialogProps) {
  const unsendableReason = describeUnsendable(email, emailsStopped);
  const canSend = unsendableReason === null;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [sendInvite, setSendInvite] = React.useState(false);
  const checkboxId = React.useId();

  const regenerateToken = useMutation(
    trpc.authenticated.projects.reviewer.regenerateToken.mutationOptions({
      onSuccess: async (result) => {
        onRegenerated(result.shareUrl);
        setSendInvite(false);
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        if (result.invite?.sent) {
          toast.success(`New link sent to ${email}.`);
        } else if (result.invite) {
          // The link was replaced either way: only the email did not leave.
          toast.warning(describeUnsentInvite(result.invite));
        }
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSendInvite(false);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Generate a new link</AlertDialogTitle>
          <AlertDialogDescription>
            The current link for{" "}
            <span className="font-medium">{reviewerName}</span> stops working.
            Send them the new one to restore their access.
            {browserHeldToken &&
              " Their browser is recognized again only once they open it."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-row items-start gap-3">
          <Checkbox
            id={checkboxId}
            checked={canSend && sendInvite}
            onCheckedChange={(checked) => setSendInvite(checked === true)}
            disabled={!canSend}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor={checkboxId}>Send the link by email</Label>
            <p className="text-sm text-muted-foreground">
              {unsendableReason ?? `The new link goes to ${email}.`}
            </p>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={regenerateToken.isPending}
            onClick={() =>
              regenerateToken.mutate({
                reviewerId,
                sendInvite: canSend && sendInvite,
              })
            }
          >
            Generate link
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// The dialog opens on active Reviewers only, so the address is all that can
// keep the email from leaving: the service refuses those cases too.
function describeUnsendable(email: string | null, emailsStopped: boolean) {
  if (email === null) return "This reviewer has no email address.";
  if (emailsStopped) {
    return "This reviewer stopped the emails from this project.";
  }
  return null;
}
