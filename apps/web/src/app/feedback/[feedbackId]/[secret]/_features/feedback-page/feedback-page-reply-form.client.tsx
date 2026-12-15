"use client";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { Reply } from "lucide-react";
import * as React from "react";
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
  const { mutate, isPending, error, reset } = usePostFeedbackPageReply({
    feedbackId,
    secret,
    onPosted: () => setBody(""),
  });
  const isEmpty = body.trim().length === 0;

  function submit() {
    if (isEmpty || isPending) return;
    mutate(body);
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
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
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {error ? (
          <p role="alert" className="mr-auto text-xs text-destructive">
            {toReplyErrorMessage(error)}
          </p>
        ) : null}
        <Button type="submit" size="sm" disabled={isEmpty || isPending}>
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
