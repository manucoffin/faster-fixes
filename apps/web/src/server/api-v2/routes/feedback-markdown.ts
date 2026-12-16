import { z } from "@hono/zod-openapi";

import {
  formatAttachmentsMarkdown,
  formatFeedbackAsMarkdown,
  type GetFeedbackOutput,
} from "@/app/_domains/feedback";

/** `format`, on the Feedback reads only: Markdown is outside the contract. */
export const FeedbackFormatQuerySchema = z
  .enum(["json", "markdown"])
  .default("json")
  .openapi({
    param: { name: "format", in: "query" },
    description:
      "`markdown` returns the Feedback as Markdown, to put in a prompt as it is. Its layout may change without notice.",
    example: "json",
  });

export const FeedbackMarkdownSchema = z.string().openapi("FeedbackMarkdown", {
  description:
    "The Feedback as Markdown. Its layout is not part of the contract and may change without notice.",
});

export const MARKDOWN_CONTENT_TYPE = "text/markdown; charset=utf-8";

/**
 * One Feedback as Markdown, from what the read service returns, with its
 * Project, its Reviewer, its assignee, its Labels, its Priority, its due date
 * and Awaiting reply, its Attachments listed after it with their signed reads.
 */
export function formatFeedbackMarkdown({
  item,
  project,
  reviewer,
  assignee,
  labels,
  priority,
  dueDate,
  awaitingReplySince,
  videoTitle,
  instanceTranscribes,
  narratedRecordingRemoved,
  attachments,
}: GetFeedbackOutput) {
  const markdown = formatFeedbackAsMarkdown({
    ...item,
    videoTitle,
    instanceTranscribes,
    narratedRecordingRemoved,
    context: {
      project,
      reviewer,
      assignee,
      labels,
      priority,
      dueDate,
      awaitingReplySince,
    },
  });
  const attachmentsSection = formatAttachmentsMarkdown(attachments);
  return attachmentsSection ? `${markdown}\n\n${attachmentsSection}` : markdown;
}

/**
 * A page of Feedback as Markdown: each Feedback in full, without its
 * conversation, then how to read the next page, since the Markdown list stays
 * paginated.
 */
export function formatFeedbackPageMarkdown(
  feedbacks: GetFeedbackOutput[],
  nextCursor: string | null,
) {
  const body =
    feedbacks.length === 0
      ? "No Feedback found."
      : feedbacks
          .map((feedback) => formatFeedbackMarkdown(feedback))
          .join("\n\n---\n\n");
  if (!nextCursor) return body;
  return `${body}\n\n---\n\nMore Feedback follows. Send \`cursor=${nextCursor}\` with the same filters to read the next page.`;
}
