"use client";

import {
  canSubmitComment,
  getComposerAttachmentIds,
} from "@/app/_domains/feedback/_helpers/comment-composer-state";
import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import type { GetFeedbackConversationOutput } from "@/app/_domains/feedback/_services/get-feedback-conversation";
import { AttachFilesButton } from "@/app/_domains/feedback/attachment-upload/attach-files-button.client";
import { AttachmentUploadChips } from "@/app/_domains/feedback/attachment-upload/attachment-upload-chips.client";
import { useAttachmentDrop } from "@/app/_domains/feedback/attachment-upload/use-attachment-drop";
import { toStoredAttachmentChip } from "@/app/_domains/feedback/attachment-upload/use-attachment-uploads";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useComposerAttachments } from "./use-composer-attachments";
import { useUpdateComment } from "./use-update-comment";

type CommentEditFormProps = {
  feedbackId: string;
  comment: GetFeedbackConversationOutput["comments"][number];
  onClose: () => void;
};

// The author's edit of a Comment: its text and its files, the Attachments it
// already has as removable chips. Saving sends the whole list, so a chip
// removed here is removed for good.
export function CommentEditForm({
  feedbackId,
  comment,
  onClose,
}: CommentEditFormProps) {
  const [draft, setDraft] = React.useState(comment.body);
  const [initialChips] = React.useState(() =>
    comment.attachments.map(toStoredAttachmentChip),
  );
  const attachments = useComposerAttachments(feedbackId, initialChips);
  const { isDragging, dropTarget, onPaste } = useAttachmentDrop(
    attachments.add,
  );
  const updateMutation = useUpdateComment({ feedbackId, onUpdated: onClose });
  const canSave =
    canSubmitComment({ body: draft, attachments: attachments.chips }) &&
    !updateMutation.isPending;

  return (
    <form
      className={cn(
        "flex flex-col gap-2 rounded-md transition-colors",
        isDragging && "bg-muted/60",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave) return;
        updateMutation.mutate({
          commentId: comment.id,
          body: draft,
          attachmentIds: getComposerAttachmentIds(attachments.chips),
        });
      }}
      {...dropTarget}
    >
      <Textarea
        aria-label="Edit comment"
        className="max-h-60 min-h-20 resize-none bg-background"
        value={draft}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onPaste={onPaste}
      />
      <AttachmentUploadChips
        chips={attachments.chips}
        refusal={attachments.refusal}
        onRemove={attachments.remove}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <AttachFilesButton
          className="mr-auto"
          disabled={updateMutation.isPending}
          onFiles={attachments.add}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={updateMutation.isPending}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          Save
        </Button>
      </div>
    </form>
  );
}
