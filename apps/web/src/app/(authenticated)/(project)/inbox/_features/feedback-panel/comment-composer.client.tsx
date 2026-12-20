"use client";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import type { ReplyEmailCase } from "@/app/_domains/feedback/_helpers/reply-email";
import type { CommentVisibility } from "@/app/_domains/feedback/_types/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { Lock, Reply } from "lucide-react";
import * as React from "react";
import {
  canSubmitComment,
  getComposerAttachmentIds,
} from "@/app/_domains/feedback/_helpers/comment-composer-state";
import { AttachFilesButton } from "@/app/_domains/feedback/attachment-upload/attach-files-button.client";
import { AttachmentUploadChips } from "@/app/_domains/feedback/attachment-upload/attachment-upload-chips.client";
import { useAttachmentDrop } from "@/app/_domains/feedback/attachment-upload/use-attachment-drop";
import { useComposerAttachments } from "./use-composer-attachments";
import { useCreateComment } from "./use-create-comment";

type CommentComposerProps = {
  feedbackId: string;
  reviewerName: string;
  replyEmail: ReplyEmailCase;
};

const NOT_EMAILED_REASONS = {
  no_email: "they have no email address",
  emails_stopped: "they stopped the emails",
  share_link_replaced: "they have not opened the Video's new Share link yet",
  replies_off: "Reply emails are off for this Project",
  reviewer_deactivated: "they are deactivated",
  email_ceiling_reached: "the Organization's email limit is reached",
} as const satisfies Record<
  Exclude<ReplyEmailCase, "will_email" | "imported">,
  string
>;

// What the Reply button does beyond posting, computed on the server.
function describeReplyEmail(reviewerName: string, replyEmail: ReplyEmailCase) {
  if (replyEmail === "will_email") {
    return `${reviewerName} will be emailed when you reply.`;
  }
  if (replyEmail === "imported") {
    return "This Feedback was imported. No Reviewer can read a reply.";
  }
  return `${reviewerName} will not be emailed: ${NOT_EMAILED_REASONS[replyEmail]}.`;
}

// One field and two submit buttons, so no mode left on can send to the
// Reviewer what was meant for the team.
export function CommentComposer({
  feedbackId,
  reviewerName,
  replyEmail,
}: CommentComposerProps) {
  const [body, setBody] = React.useState("");
  const attachments = useComposerAttachments(feedbackId);
  const { isDragging, dropTarget, onPaste } = useAttachmentDrop(
    attachments.add,
  );
  const { mutate, isPending } = useCreateComment({
    feedbackId,
    onCreated: () => {
      setBody("");
      attachments.clear();
    },
  });
  const canSubmit =
    canSubmitComment({ body, attachments: attachments.chips }) && !isPending;

  function submit(visibility: CommentVisibility) {
    if (!canSubmit) return;
    mutate({
      feedbackId,
      body,
      visibility,
      attachmentIds: getComposerAttachmentIds(attachments.chips),
    });
  }

  return (
    <form
      className={cn(
        "flex shrink-0 flex-col gap-2 border-t bg-background p-3 transition-colors",
        isDragging && "bg-muted/60",
      )}
      onSubmit={(event) => event.preventDefault()}
      {...dropTarget}
    >
      <Textarea
        aria-label="Comment"
        placeholder="Write in Markdown."
        className="max-h-60 min-h-20 resize-none"
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => setBody(event.target.value)}
        onPaste={onPaste}
      />
      <AttachmentUploadChips
        chips={attachments.chips}
        refusal={attachments.refusal}
        onRemove={attachments.remove}
      />
      <p className="text-xs text-muted-foreground">
        {describeReplyEmail(reviewerName, replyEmail)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <AttachFilesButton
          className="mr-auto"
          disabled={isPending}
          onFiles={attachments.add}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canSubmit}
          onClick={() => submit("internal")}
        >
          <Lock className="size-3.5" />
          Add internal note
        </Button>
        <Button
          type="button"
          size="sm"
          className="min-w-0"
          disabled={!canSubmit}
          onClick={() => submit("reviewer")}
        >
          <Reply className="size-3.5" />
          <span className="truncate">Reply to {reviewerName}</span>
        </Button>
      </div>
    </form>
  );
}
