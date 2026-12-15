"use client";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import type { CommentVisibility } from "@/app/_domains/feedback/_types/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { Lock, Reply } from "lucide-react";
import * as React from "react";
import { useCreateComment } from "./use-create-comment";

type CommentComposerProps = {
  feedbackId: string;
  reviewerName: string;
  isImported: boolean;
};

// One field and two submit buttons, so no mode left on can send to the
// Reviewer what was meant for the team.
export function CommentComposer({
  feedbackId,
  reviewerName,
  isImported,
}: CommentComposerProps) {
  const [body, setBody] = React.useState("");
  const { mutate, isPending } = useCreateComment({
    feedbackId,
    onCreated: () => setBody(""),
  });
  const isEmpty = body.trim().length === 0;

  function submit(visibility: CommentVisibility) {
    if (isEmpty || isPending) return;
    mutate({ feedbackId, body, visibility });
  }

  return (
    <form
      className="flex shrink-0 flex-col gap-2 border-t bg-background p-3"
      onSubmit={(event) => event.preventDefault()}
    >
      <Textarea
        aria-label="Comment"
        placeholder="Write in Markdown."
        className="max-h-60 min-h-20 resize-none"
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => setBody(event.target.value)}
      />
      {isImported && (
        <p className="text-xs text-muted-foreground">
          This Feedback was imported. {reviewerName} can read a reply in the
          Widget only.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isEmpty || isPending}
          onClick={() => submit("internal")}
        >
          <Lock className="size-3.5" />
          Add internal note
        </Button>
        <Button
          type="button"
          size="sm"
          className="min-w-0"
          disabled={isEmpty || isPending}
          onClick={() => submit("reviewer")}
        >
          <Reply className="size-3.5" />
          <span className="truncate">Reply to {reviewerName}</span>
        </Button>
      </div>
    </form>
  );
}
