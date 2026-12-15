import type { CommentRead } from "../_services/_comment-read";

type ConversationComment = Pick<
  CommentRead,
  "visibility" | "body" | "author" | "createdAt" | "editedAt"
>;

const AUTHOR_KIND_LABELS: Record<
  ConversationComment["author"]["kind"],
  string
> = {
  user: "Member",
  reviewer: "Reviewer",
  api: "API",
};

const VISIBILITY_LABELS: Record<ConversationComment["visibility"], string> = {
  internal: "Internal note, not shown to the Reviewer",
  reviewer: "Reply, shown to the Reviewer",
};

function quoteBody(body: string) {
  return body
    .trim()
    .split("\n")
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n");
}

/**
 * The conversation of a Feedback as a Markdown section, oldest first, each
 * Comment labelled with its author and its visibility. `hasMore` says the
 * section stops short of the whole conversation.
 */
export function formatConversationMarkdown(
  comments: ConversationComment[],
  { hasMore = false }: { hasMore?: boolean } = {},
) {
  const lines = ["## Conversation", ""];
  if (comments.length === 0) {
    lines.push("No Comments yet.");
    return lines.join("\n");
  }

  const blocks = comments.map((comment) => {
    const edited = comment.editedAt ? ", edited" : "";
    return [
      `**${comment.author.name}** (${AUTHOR_KIND_LABELS[comment.author.kind]}) · ${VISIBILITY_LABELS[comment.visibility]} · ${comment.createdAt.toISOString()}${edited}`,
      "",
      quoteBody(comment.body),
    ].join("\n");
  });
  lines.push(blocks.join("\n\n"));

  if (hasMore) {
    lines.push(
      "",
      "More Comments follow. Read the whole conversation with `GET /api/v2/feedbacks/{id}/comments`.",
    );
  }
  return lines.join("\n");
}
