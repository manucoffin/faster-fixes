import type { ReviewerReplyWithAttachments } from "@/app/_domains/feedback/_services/_reviewer-reply";

/**
 * A Reply as the Widget reads it. Its `attachments` field is left out when it
 * has none, as on a Feedback item.
 */
export function formatWidgetReply({
  attachments,
  ...reply
}: ReviewerReplyWithAttachments) {
  return {
    id: reply.id,
    body: reply.body,
    author: reply.author,
    createdAt: reply.createdAt,
    ...(attachments.length > 0 ? { attachments } : {}),
  };
}
