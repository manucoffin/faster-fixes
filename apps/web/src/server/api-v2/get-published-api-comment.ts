import { getPublishedComment } from "@/app/_domains/feedback/_services/get-published-comment";

import { serializeComment } from "./routes/comment-schema";

type GetPublishedApiCommentInput = {
  commentId: string;
  organizationId: string;
};

/**
 * One Comment in the v2 `Comment` shape, for a Webhook event of Payload
 * version 2: the API's own read and serializer, so the resource and the
 * payload cannot drift. Comes with the author's columns as written, from
 * which the event names its Actor. `null` when the Comment is gone.
 */
export async function getPublishedApiComment({
  commentId,
  organizationId,
}: GetPublishedApiCommentInput) {
  const read = await getPublishedComment({ commentId, organizationId });
  if (!read) return null;
  return {
    comment: serializeComment(read.comment),
    authorColumns: read.authorColumns,
  };
}
