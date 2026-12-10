"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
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
import { Link2 } from "lucide-react";
import { toast } from "sonner";

type RegenerateReviewerTokenButtonProps = {
  reviewerId: string;
  reviewerName: string;
  onRegenerated: (shareUrl: string) => void;
};

export function RegenerateReviewerTokenButton({
  reviewerId,
  reviewerName,
  onRegenerated,
}: RegenerateReviewerTokenButtonProps) {
  const trpc = useTRPC();

  const regenerateToken = useMutation(
    trpc.authenticated.projects.reviewer.regenerateToken.mutationOptions({
      onSuccess: (result) => {
        onRegenerated(result.shareUrl);
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );

  return (
    <AlertDialog>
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
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => regenerateToken.mutate({ reviewerId })}
          >
            Generate link
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
