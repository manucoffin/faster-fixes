import type { Prisma } from "@workspace/db/types";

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

/** The Replies of a Feedback as a nested read selects them, oldest first. */
export const reviewerRepliesQuery = {
  where: { visibility: "reviewer" },
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  select: reviewerReplySelect,
} satisfies Prisma.Feedback$commentsArgs;

type ReviewerReplyRow = Prisma.CommentGetPayload<{
  select: typeof reviewerReplySelect;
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
