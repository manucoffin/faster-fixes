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
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import { Link2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

type RegenerateReviewerTokenButtonProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  email: string | null;
  onRegenerated: (shareUrl: string) => void;
};

export function RegenerateReviewerTokenButton({
  projectId,
  reviewerId,
  reviewerName,
  email,
  onRegenerated,
}: RegenerateReviewerTokenButtonProps) {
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
      onOpenChange={(open) => {
        if (!open) setSendInvite(false);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={regenerateToken.isPending}>
          <Link2 className="size-4" />
          New link
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Generate a new link</AlertDialogTitle>
          <AlertDialogDescription>
            The current link for{" "}
            <span className="font-medium">{reviewerName}</span> stops working.
            Send them the new one to restore their access.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-row items-start gap-3">
          <Checkbox
            id={checkboxId}
            checked={email !== null && sendInvite}
            onCheckedChange={(checked) => setSendInvite(checked === true)}
            disabled={email === null}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor={checkboxId}>Send the link by email</Label>
            <p className="text-sm text-muted-foreground">
              {email === null
                ? "This reviewer has no email address."
                : `The new link goes to ${email}.`}
            </p>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              regenerateToken.mutate({
                reviewerId,
                sendInvite: email !== null && sendInvite,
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
