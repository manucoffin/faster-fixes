"use client";

import { AttachmentList } from "@/app/_domains/feedback/_components/attachment-list.client";
import { CommentMarkdown } from "@/app/_domains/feedback/_components/comment-markdown";
import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback/_helpers/comment-visibility";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { format } from "date-fns";
import { Reply } from "lucide-react";
import { useState } from "react";
import type { ReviewReply } from "../../_types/review-page-data";
import { toReplyErrorMessage, usePostReply } from "./use-post-reply";

type FeedbackRepliesProps = {
  secret: string;
  videoId: string;
  feedbackId: string;
  replies: ReviewReply[];
  /** The caller wrote this Feedback, so they may reply under it. */
  isOwn: boolean;
};

/** The conversation under a Feedback: its Replies, and a field for its Reviewer. */
export function FeedbackReplies({
  secret,
  videoId,
  feedbackId,
  replies,
  isOwn,
}: FeedbackRepliesProps) {
  const [isReplying, setIsReplying] = useState(false);

  if (replies.length === 0 && !isOwn) return null;

  return (
    <section
      aria-label="Replies"
      className="mt-2 flex flex-col gap-2 border-t pt-2"
    >
      {replies.length > 0 ? (
        <ol className="flex flex-col gap-2">
          {replies.map((reply) => (
            <li key={reply.id}>
              <ReplyItem reply={reply} isOwnFeedback={isOwn} />
            </li>
          ))}
        </ol>
      ) : null}

      {isOwn && isReplying ? (
        <ReplyForm
          secret={secret}
          videoId={videoId}
          feedbackId={feedbackId}
          onDone={() => setIsReplying(false)}
        />
      ) : null}
      {isOwn && !isReplying ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="self-start text-muted-foreground"
          onClick={() => setIsReplying(true)}
        >
          <Reply className="size-3.5" />
          Reply
        </Button>
      ) : null}
    </section>
  );
}

type ReplyItemProps = {
  reply: ReviewReply;
  isOwnFeedback: boolean;
};

function ReplyItem({ reply, isOwnFeedback }: ReplyItemProps) {
  const createdAt = new Date(reply.createdAt);
  // Only a Feedback's own Reviewer replies under it as a Reviewer.
  const isMine = reply.author.kind === "reviewer" && isOwnFeedback;

  return (
    <article
      className={cn(
        "flex flex-col gap-1 rounded-md border px-2.5 py-1.5",
        reply.author.kind === "reviewer" ? "bg-muted/50" : "bg-background",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {isMine ? "You" : reply.author.name}
        </span>
        <time
          dateTime={createdAt.toISOString()}
          title={createdAt.toLocaleString()}
        >
          {format(createdAt, "PP, p")}
        </time>
      </header>
      {reply.body ? <CommentMarkdown body={reply.body} /> : null}
      <AttachmentList attachments={reply.attachments} className="pt-0.5" />
    </article>
  );
}

type ReplyFormProps = {
  secret: string;
  videoId: string;
  feedbackId: string;
  onDone: () => void;
};

function ReplyForm({ secret, videoId, feedbackId, onDone }: ReplyFormProps) {
  const [body, setBody] = useState("");
  const { mutate, isPending, error, reset } = usePostReply({
    secret,
    videoId,
    feedbackId,
    onPosted: () => {
      setBody("");
      onDone();
    },
  });
  const isEmpty = body.trim().length === 0;

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isEmpty && !isPending) mutate(body);
      }}
    >
      <Textarea
        aria-label="Reply"
        placeholder="Write a reply in Markdown."
        className="max-h-48 min-h-20 resize-y text-sm"
        autoFocus
        value={body}
        maxLength={COMMENT_BODY_MAX_LENGTH}
        onChange={(event) => {
          setBody(event.target.value);
          if (error) reset();
        }}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error ? (
          <p role="alert" className="mr-auto text-xs text-destructive">
            {toReplyErrorMessage(error)}
          </p>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={isEmpty || isPending}>
          Send reply
        </Button>
      </div>
    </form>
  );
}
