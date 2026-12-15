"use client";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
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
import { Textarea } from "@workspace/ui/components/textarea";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { CommentBubble } from "../../_components/comment-bubble";
import { useDeleteComment } from "./use-delete-comment";
import { useUpdateComment } from "./use-update-comment";

type CommentItemProps = {
  feedbackId: string;
  comment: GetFeedbackConversationOutput["comments"][number];
};

// A Comment with the menu its reader may use: Edit for the author, Delete for
// the author, an owner or an admin. No menu is drawn for anyone else.
export function CommentItem({ feedbackId, comment }: CommentItemProps) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const updateMutation = useUpdateComment({
    feedbackId,
    onUpdated: () => setDraft(null),
  });
  const deleteMutation = useDeleteComment({ feedbackId });
  const { permissions } = comment;
  const kind = comment.visibility === "internal" ? "internal note" : "reply";

  const actions = (permissions.edit || permissions.delete) &&
    draft === null && (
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
            <DropdownMenuItem onSelect={() => setDraft(comment.body)}>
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

  const editor = draft !== null && (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim().length === 0 || updateMutation.isPending) return;
        updateMutation.mutate({ commentId: comment.id, body: draft });
      }}
    >
      <Textarea
        aria-label="Edit comment"
        className="max-h-60 min-h-20 resize-none bg-background"
        value={draft}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={updateMutation.isPending}
          onClick={() => setDraft(null)}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={draft.trim().length === 0 || updateMutation.isPending}
        >
          Save
        </Button>
      </div>
    </form>
  );

  return (
    <>
      <CommentBubble
        comment={comment}
        actions={actions || undefined}
        editor={editor || undefined}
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
