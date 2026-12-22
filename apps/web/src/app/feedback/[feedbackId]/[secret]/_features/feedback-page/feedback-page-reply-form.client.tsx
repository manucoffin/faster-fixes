"use client";

import {
  canSubmitComment,
  getComposerAttachmentIds,
} from "@/app/_domains/feedback/_helpers/comment-composer-state";
import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import { AttachFilesButton } from "@/app/_domains/feedback/attachment-upload/attach-files-button.client";
import { AttachmentUploadChips } from "@/app/_domains/feedback/attachment-upload/attachment-upload-chips.client";
import { useAttachmentDrop } from "@/app/_domains/feedback/attachment-upload/use-attachment-drop";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { Reply } from "lucide-react";
import * as React from "react";
import { useFeedbackPageAttachments } from "./use-feedback-page-attachments";
import { FeedbackPageRequestError } from "./use-feedback-page-query";
import { usePostFeedbackPageReply } from "./use-post-feedback-page-reply";

type FeedbackPageReplyFormProps = {
  feedbackId: string;
  secret: string;
};

export function FeedbackPageReplyForm({
  feedbackId,
  secret,
}: FeedbackPageReplyFormProps) {
  const [body, setBody] = React.useState("");
  const attachments = useFeedbackPageAttachments({ feedbackId, secret });
  const { isDragging, dropTarget, onPaste } = useAttachmentDrop(
    attachments.add,
  );
  const { mutate, isPending, error, reset } = usePostFeedbackPageReply({
    feedbackId,
    secret,
    onPosted: () => {
      setBody("");
      attachments.clear();
    },
  });
  const canSubmit =
    canSubmitComment({ body, attachments: attachments.chips }) && !isPending;

  function submit() {
    if (!canSubmit) return;
    mutate({
      body,
      attachmentIds: getComposerAttachmentIds(attachments.chips),
    });
  }

  return (
    <form
      className={cn(
        "-m-2 flex flex-col gap-2 rounded-lg p-2 transition-colors",
        isDragging && "bg-muted/60",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      {...dropTarget}
    >
      <Textarea
        aria-label="Reply"
        placeholder="Write a reply in Markdown."
        className="max-h-60 min-h-24 resize-y"
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => {
          setBody(event.target.value);
          if (error) reset();
        }}
        onPaste={onPaste}
      />
      <AttachmentUploadChips
        chips={attachments.chips}
        refusal={attachments.refusal}
        onRemove={attachments.remove}
      />
      <div className="flex flex-wrap items-center gap-3">
        <AttachFilesButton
          disabled={isPending}
          onFiles={(files) => {
            if (error) reset();
            attachments.add(files);
          }}
        />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {toReplyErrorMessage(error)}
          </p>
        ) : null}
        <Button
          type="submit"
          size="sm"
          className="ml-auto"
          disabled={!canSubmit}
        >
          <Reply className="size-3.5" />
          Send reply
        </Button>
      </div>
    </form>
  );
}

function toReplyErrorMessage(error: Error): string {
  if (error instanceof FeedbackPageRequestError) {
    if (error.code === "rate_limited") {
      return "Too many replies on this Feedback in the last hour. Try again later.";
    }
    if (error.code === "link_not_found") return "This link no longer works.";
  }
  return error.message;
}
