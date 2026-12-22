"use client";

import type { GetFeedbackConversationOutput } from "@/app/_domains/feedback/_services/get-feedback-conversation";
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
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { CommentBubble } from "../../_components/comment-bubble";
import { AttachmentActions } from "./attachment-actions.client";
import { CommentEditForm } from "./comment-edit-form.client";
import { useDeleteComment } from "./use-delete-comment";

type CommentItemProps = {
  feedbackId: string;
  comment: GetFeedbackConversationOutput["comments"][number];
};

// A Comment with the menu its reader may use: Edit for the author, Delete for
// the author, an owner or an admin, and Remove on each of its files for the
// same. No menu is drawn for anyone else.
export function CommentItem({ feedbackId, comment }: CommentItemProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const deleteMutation = useDeleteComment({ feedbackId });
  const { permissions } = comment;
  const kind = comment.visibility === "internal" ? "internal note" : "reply";

  const actions = (permissions.edit || permissions.delete) && !isEditing && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-5 text-muted-foreground"
          aria-label="Comment actions"
        >
          <MoreHorizontal className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {permissions.edit && (
          <DropdownMenuItem onSelect={() => setIsEditing(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
        )}
        {permissions.delete && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setIsConfirmOpen(true)}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const editor = isEditing && (
    <CommentEditForm
      feedbackId={feedbackId}
      comment={comment}
      onClose={() => setIsEditing(false)}
    />
  );

  return (
    <>
      <CommentBubble
        comment={comment}
        actions={actions || undefined}
        editor={editor || undefined}
        renderAttachmentActions={
          permissions.removeAttachment
            ? (attachment) => (
                <AttachmentActions
                  feedbackId={feedbackId}
                  attachment={attachment}
                  parent={{
                    kind: "comment",
                    commentId: comment.id,
                    body: comment.body,
                    attachmentCount: comment.attachments.length,
                    label: kind,
                  }}
                />
              )
            : undefined
        }
      />
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {kind}?</AlertDialogTitle>
            <AlertDialogDescription>
              The {kind} is removed for good. The Activity records that it was
              deleted and who wrote it, not what it said.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate({ commentId: comment.id })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
