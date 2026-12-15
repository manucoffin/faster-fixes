"use client";

import { ATTACHMENT_PICKER_ACCEPT } from "@/app/_domains/feedback/_helpers/attachment-pick";
import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import type { ReplyEmailCase } from "@/app/_domains/feedback/_helpers/reply-email";
import type { CommentVisibility } from "@/app/_domains/feedback/_types/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { Lock, Paperclip, Reply } from "lucide-react";
import * as React from "react";
import {
  canSubmitComment,
  getComposerAttachmentIds,
} from "../../_helpers/comment-composer-state";
import { ComposerAttachmentChips } from "./composer-attachment-chips.client";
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
    return `This Feedback was imported. ${reviewerName} can read a reply in the Widget only.`;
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
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const attachments = useComposerAttachments(feedbackId);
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

  function hasFiles(event: React.DragEvent) {
    return event.dataTransfer.types.includes("Files");
  }

  return (
    <form
      className={cn(
        "flex shrink-0 flex-col gap-2 border-t bg-background p-3 transition-colors",
        isDragging && "bg-muted/60",
      )}
      onSubmit={(event) => event.preventDefault()}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return;
        }
        setIsDragging(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsDragging(false);
        attachments.add([...event.dataTransfer.files]);
      }}
    >
      <Textarea
        aria-label="Comment"
        placeholder="Write in Markdown."
        className="max-h-60 min-h-20 resize-none"
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => setBody(event.target.value)}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          if (files.length === 0) return;
          event.preventDefault();
          attachments.add(files);
        }}
      />
      <ComposerAttachmentChips
        chips={attachments.chips}
        refusal={attachments.refusal}
        onRemove={attachments.remove}
      />
      <p className="text-xs text-muted-foreground">
        {describeReplyEmail(reviewerName, replyEmail)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ATTACHMENT_PICKER_ACCEPT}
          className="hidden"
          tabIndex={-1}
          onChange={(event) => {
            attachments.add([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mr-auto text-muted-foreground"
          disabled={isPending}
          onClick={() => fileInput.current?.click()}
        >
          <Paperclip className="size-3.5" />
          Attach files
        </Button>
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
