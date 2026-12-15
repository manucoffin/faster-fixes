import type { Prisma } from "@workspace/db/types";

import type { AttachmentLink } from "../_types/attachment-link";
import { parentAttachmentsSelect, toAttachmentLinks } from "./_attachment-read";

// The one shaping of a Comment for a Reviewer, shared by every Reviewer
// surface, so none of them can publish an Internal note or a token's name.

export const reviewerReplySelect = {
  id: true,
  visibility: true,
  body: true,
  createdAt: true,
  authorKind: true,
  authorName: true,
  authorUser: { select: { name: true } },
  authorReviewer: { select: { name: true } },
} satisfies Prisma.CommentSelect;

/**
 * The Replies of a Feedback as a nested read selects them for a page, oldest
 * first, each with its `ready` Attachments.
 */
export const reviewerRepliesQuery = {
  where: { visibility: "reviewer" },
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  select: { ...reviewerReplySelect, attachments: parentAttachmentsSelect },
} satisfies Prisma.Feedback$commentsArgs;

// Signed like the Screenshot: the pages read their data again as they are used.
export const REVIEWER_ATTACHMENT_URL_EXPIRES_IN = 3600;

type ReviewerReplyRow = Prisma.CommentGetPayload<{
  select: typeof reviewerReplySelect;
}>;

type ReviewerReplyWithAttachmentsRow = Prisma.CommentGetPayload<{
  select: (typeof reviewerRepliesQuery)["select"];
}>;

export type ReviewerReply = {
  id: string;
  body: string;
  createdAt: Date;
  author: { kind: "team" | "reviewer"; name: string };
};

/**
 * The Replies a Reviewer reads, in the order given. An Internal note is
 * dropped even if a caller selected one. A Member shows their profile name,
 * and a Reply written through an API token shows the Organization's name.
 */
export function toReviewerReplies(
  comments: ReviewerReplyRow[],
  organizationName: string,
): ReviewerReply[] {
  return comments.flatMap((comment) => {
    if (comment.visibility !== "reviewer") return [];

    return [
      {
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt,
        author: toReviewerFacingAuthor(comment, organizationName),
      },
    ];
  });
}

export type ReviewerReplyWithAttachments = ReviewerReply & {
  attachments: AttachmentLink[];
};

/**
 * The Replies a page shows a Reviewer, shaped as `toReviewerReplies` does,
 * each with its Attachments signed as a download. An Internal note is dropped
 * before anything of it is signed, so none of its files can reach a Reviewer.
 */
export async function toReviewerRepliesWithAttachments(
  comments: ReviewerReplyWithAttachmentsRow[],
  organizationName: string,
): Promise<ReviewerReplyWithAttachments[]> {
  const replies = comments.filter(
    (comment) => comment.visibility === "reviewer",
  );
  const shaped = toReviewerReplies(replies, organizationName);
  return Promise.all(
    shaped.map(async (reply, index) => ({
      ...reply,
      attachments: await toAttachmentLinks(
        replies[index]?.attachments ?? [],
        REVIEWER_ATTACHMENT_URL_EXPIRES_IN,
      ),
    })),
  );
}

function toReviewerFacingAuthor(
  comment: ReviewerReplyRow,
  organizationName: string,
): ReviewerReply["author"] {
  switch (comment.authorKind) {
    case "reviewer":
      return {
        kind: "reviewer",
        name: comment.authorReviewer?.name ?? comment.authorName,
      };
    case "user":
      // The kept copy stands in once the User is gone.
      return {
        kind: "team",
        name: comment.authorUser?.name ?? comment.authorName,
      };
    default:
      return { kind: "team", name: organizationName };
  }
}
