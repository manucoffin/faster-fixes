import type { CommentRead } from "../_services/_comment-read";
import {
  formatAttachmentLines,
  type MarkdownAttachment,
} from "./format-attachments-markdown";
import { quoteMarkdownInline, quoteMarkdownLines } from "./quote-markdown";

type ConversationComment = Pick<
  CommentRead,
  "visibility" | "body" | "author" | "createdAt" | "editedAt"
> & { attachments: MarkdownAttachment[] };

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

// A Member and the API are named by the Organization; a Reviewer is not, nor
// is an MCP client, whose name comes from its own document.
function formatAuthorName(author: ConversationComment["author"]) {
  if (author.kind === "reviewer") return quoteMarkdownInline(author.name);
  const client =
    author.kind === "user" && author.clientName
      ? ` via ${quoteMarkdownInline(author.clientName)}`
      : "";
  return `**${author.name}**${client}`;
}

/**
 * The conversation of a Feedback as a Markdown section, oldest first, each
 * Comment labelled with its author, the MCP client a Member wrote through,
 * and its visibility. `hasMore` says the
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
    const { attachments } = comment;
    // A Comment of files alone has no text to quote.
    const body =
      comment.body.trim() === ""
        ? []
        : ["", quoteMarkdownLines(comment.body.trim())];
    return [
      `${formatAuthorName(comment.author)} (${AUTHOR_KIND_LABELS[comment.author.kind]}) · ${VISIBILITY_LABELS[comment.visibility]} · ${comment.createdAt.toISOString()}${edited}`,
      ...body,
      ...(attachments.length > 0
        ? ["", "Attachments:", ...formatAttachmentLines(attachments)]
        : []),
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
