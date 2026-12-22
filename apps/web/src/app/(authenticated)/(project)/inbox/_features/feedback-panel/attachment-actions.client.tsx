"use client";

import type { AttachmentLink } from "@/app/_domains/feedback/_types/attachment-link";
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
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { MoreHorizontal, Trash2 } from "lucide-react";
import * as React from "react";
import { getAttachmentRemoval } from "../../_helpers/attachment-removal";
import { useDeleteComment } from "./use-delete-comment";
import { useRemoveAttachment } from "./use-remove-attachment";

type AttachmentParent =
  | { kind: "feedback" }
  | {
      kind: "comment";
      commentId: string;
      body: string;
      attachmentCount: number;
      /** "reply" or "internal note", as the dialog names the Comment. */
      label: string;
    };

type AttachmentActionsProps = {
  feedbackId: string;
  attachment: AttachmentLink;
  parent: AttachmentParent;
};

// The menu on one Attachment, drawn only for whoever may remove it. Removing
// asks first; the last file of a Comment with no text sends to its deletion.
export function AttachmentActions({
  feedbackId,
  attachment,
  parent,
}: AttachmentActionsProps) {
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const removal = getAttachmentRemoval(parent);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="size-6 shrink-0 shadow-sm"
            aria-label={`Actions for ${attachment.filename}`}
          >
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setIsConfirmOpen(true)}
          >
            <Trash2 />
            Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          {removal === "delete_comment" && parent.kind === "comment" ? (
            <DeleteCommentInstead
              feedbackId={feedbackId}
              filename={attachment.filename}
              commentId={parent.commentId}
              label={parent.label}
            />
          ) : (
            <RemoveAttachment
              feedbackId={feedbackId}
              attachment={attachment}
              onRemoved={() => setIsConfirmOpen(false)}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type RemoveAttachmentProps = {
  feedbackId: string;
  attachment: AttachmentLink;
  onRemoved: () => void;
};

function RemoveAttachment({
  feedbackId,
  attachment,
  onRemoved,
}: RemoveAttachmentProps) {
  const { mutate, isPending } = useRemoveAttachment({ feedbackId, onRemoved });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="break-all">
          Remove {attachment.filename}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          The file is removed for good. The Activity records its name and who
          removed it.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          disabled={isPending}
          onClick={(event) => {
            // Stays open until the removal lands, so a refusal is seen here.
            event.preventDefault();
            mutate({ attachmentId: attachment.id });
          }}
        >
          Remove
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}

type DeleteCommentInsteadProps = {
  feedbackId: string;
  filename: string;
  commentId: string;
  label: string;
};

function DeleteCommentInstead({
  feedbackId,
  filename,
  commentId,
  label,
}: DeleteCommentInsteadProps) {
  const { mutate, isPending } = useDeleteComment({ feedbackId });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this {label} instead?</AlertDialogTitle>
        <AlertDialogDescription className="break-words">
          {filename} is all this {label} holds, so it cannot be removed alone.
          Delete the {label} to remove it for good.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          disabled={isPending}
          onClick={() => mutate({ commentId })}
        >
          Delete {label}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
