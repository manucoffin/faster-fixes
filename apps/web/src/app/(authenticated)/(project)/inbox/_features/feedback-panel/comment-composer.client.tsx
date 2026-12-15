"use client";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { Lock } from "lucide-react";
import * as React from "react";
import { useCreateComment } from "./use-create-comment";

type CommentComposerProps = {
  feedbackId: string;
};

export function CommentComposer({ feedbackId }: CommentComposerProps) {
  const [body, setBody] = React.useState("");
  const { mutate, isPending } = useCreateComment({
    feedbackId,
    onCreated: () => setBody(""),
  });
  const isEmpty = body.trim().length === 0;

  return (
    <form
      className="flex shrink-0 flex-col gap-2 border-t bg-background p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (isEmpty || isPending) return;
        mutate({ feedbackId, body });
      }}
    >
      <Textarea
        aria-label="Comment"
        placeholder="Write in Markdown."
        className="max-h-60 min-h-20 resize-none"
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={isEmpty || isPending}
        >
          <Lock className="size-3.5" />
          Add internal note
        </Button>
      </div>
    </form>
  );
}
