import { CommentMarkdown } from "@/app/_domains/feedback/_components/comment-markdown";
import type { GetFeedbackConversationOutput } from "@/app/_domains/feedback/_services/get-feedback-conversation";
import { resolveS3Url } from "@/utils/url/resolve-s3-url";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { cn } from "@workspace/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { Lock } from "lucide-react";
import type * as React from "react";
import { AttachmentList } from "@/app/_domains/feedback/_components/attachment-list.client";

type CommentBubbleProps = {
  comment: GetFeedbackConversationOutput["comments"][number];
  // The menu of what the reader may do to the Comment, beside its time.
  actions?: React.ReactNode;
  // Stands in for the body and the files while the Comment is being edited.
  editor?: React.ReactNode;
  // The menu on each Attachment, for a reader who may remove it.
  renderAttachmentActions?: React.ComponentProps<
    typeof AttachmentList
  >["renderActions"];
};

const AUTHOR_TAGS = { reviewer: "Reviewer", api: "API" } as const;

// The Reviewer writes on the left and the team on the right. An Internal note
// is amber, the one colour that says the Reviewer never reads it.
export function CommentBubble({
  comment,
  actions,
  editor,
  renderAttachmentActions,
}: CommentBubbleProps) {
  const isInternal = comment.visibility === "internal";
  const { author } = comment;
  const isReviewer = author.kind === "reviewer";
  const tag = author.kind === "user" ? null : AUTHOR_TAGS[author.kind];
  const createdAt = new Date(comment.createdAt);

  return (
    <article
      className={cn(
        "flex items-start gap-2",
        isReviewer ? "flex-row pr-8" : "flex-row-reverse pl-8",
      )}
    >
      <Avatar className="mt-0.5 size-6">
        <AvatarImage
          src={author.image ? resolveS3Url(author.image) : undefined}
          className="object-cover"
        />
        <AvatarFallback className="text-[10px]">
          {author.name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-1",
          isReviewer ? "items-start" : "items-end",
        )}
      >
        <header className="flex max-w-full items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate font-medium text-foreground">
            {author.name}
          </span>
          {author.clientName && (
            <span className="truncate">via {author.clientName}</span>
          )}
          {tag && (
            <span className="shrink-0 rounded border px-1 py-px text-[10px] leading-none font-medium">
              {tag}
            </span>
          )}
          <time
            className="shrink-0"
            dateTime={createdAt.toISOString()}
            title={createdAt.toLocaleString()}
          >
            {formatDistanceToNow(createdAt, { addSuffix: true })}
          </time>
          {comment.editedAt && <span className="shrink-0">edited</span>}
          {actions}
        </header>

        <div
          className={cn(
            "flex w-full flex-col gap-1.5 rounded-lg border px-3 py-2",
            isInternal &&
              "border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/5",
            isReviewer && "bg-muted/50",
            !isInternal && !isReviewer && "bg-background",
          )}
        >
          {isInternal && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              <Lock className="size-3" />
              Internal note
            </span>
          )}
          {editor ??
            // A Comment made of Attachments alone has no text block.
            (comment.body.trim().length > 0 && (
              <CommentMarkdown body={comment.body} />
            ))}
          {!editor && (
            <AttachmentList
              attachments={comment.attachments}
              renderActions={renderAttachmentActions}
            />
          )}
        </div>
        {comment.email && (
          <ReplyEmailMark
            mark={comment.email}
            notifiedAt={comment.notifiedAt}
          />
        )}
      </div>
    </article>
  );
}

type ReplyEmailMarkProps = {
  mark: NonNullable<CommentBubbleProps["comment"]["email"]>;
  notifiedAt: Date | null;
};

function ReplyEmailMark({ mark, notifiedAt }: ReplyEmailMarkProps) {
  if (mark === "emailed" && notifiedAt) {
    const at = new Date(notifiedAt);
    return (
      <p className="text-xs text-muted-foreground">
        Emailed{" "}
        <time dateTime={at.toISOString()} title={at.toLocaleString()}>
          {formatDistanceToNow(at, { addSuffix: true })}
        </time>
      </p>
    );
  }
  return (
    <p className="text-xs text-muted-foreground">
      {mark === "pending" ? "Email pending" : "Not emailed"}
    </p>
  );
}
