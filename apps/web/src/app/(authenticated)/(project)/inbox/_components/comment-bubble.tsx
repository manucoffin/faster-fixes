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

type CommentBubbleProps = {
  comment: GetFeedbackConversationOutput["comments"][number];
};

// The team writes on the right. An Internal note is amber, the one colour that
// says the Reviewer never reads it.
export function CommentBubble({ comment }: CommentBubbleProps) {
  const isInternal = comment.visibility === "internal";
  const { author } = comment;
  const createdAt = new Date(comment.createdAt);

  return (
    <article className="flex flex-row-reverse items-start gap-2 pl-8">
      <Avatar className="mt-0.5 size-6">
        <AvatarImage
          src={author.image ? resolveS3Url(author.image) : undefined}
          className="object-cover"
        />
        <AvatarFallback className="text-[10px]">
          {author.name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex min-w-0 flex-1 flex-col items-end gap-1">
        <header className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate font-medium text-foreground">
            {author.name}
          </span>
          <time
            dateTime={createdAt.toISOString()}
            title={createdAt.toLocaleString()}
          >
            {formatDistanceToNow(createdAt, { addSuffix: true })}
          </time>
        </header>

        <div
          className={cn(
            "flex w-full flex-col gap-1.5 rounded-lg border px-3 py-2",
            isInternal
              ? "border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/5"
              : "bg-background",
          )}
        >
          {isInternal && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              <Lock className="size-3" />
              Internal note
            </span>
          )}
          <CommentMarkdown body={comment.body} />
        </div>
      </div>
    </article>
  );
}
