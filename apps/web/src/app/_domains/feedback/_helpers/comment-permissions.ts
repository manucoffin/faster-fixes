type CommentAuthorship = {
  authorKind: string;
  authorUserId: string | null;
};

/** Only the Member who wrote a Comment may edit it. */
export function canEditComment(comment: CommentAuthorship, userId: string) {
  return comment.authorKind === "user" && comment.authorUserId === userId;
}

/**
 * The author may delete a Comment, and an `owner` or `admin` any Comment of
 * the Project, a Reviewer's Reply included.
 */
export function canDeleteComment(
  comment: CommentAuthorship,
  member: { userId: string; role: string },
) {
  return (
    canEditComment(comment, member.userId) ||
    member.role === "owner" ||
    member.role === "admin"
  );
}

/** The name a User is shown under once their account is deleted. */
export const DELETED_USER_NAME = "Deleted user";
