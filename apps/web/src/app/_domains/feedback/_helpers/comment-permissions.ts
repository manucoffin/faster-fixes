import type { ActorOf } from "../_types/actor";

type CommentAuthorship = {
  authorKind: string;
  authorUserId: string | null;
  authorTokenId: string | null;
};

/** Who asks to change a Comment: a Member with their Role, or an API token. */
type CommentEditorRights =
  | { actor: ActorOf<"user">; role: string }
  | { actor: ActorOf<"api"> };

/**
 * Only the author may edit a Comment. For one written through a token, that
 * exact token: a revoked or deleted token's Comments are frozen.
 */
export function canEditComment(
  comment: CommentAuthorship,
  actor: ActorOf<"user" | "api">,
) {
  return actor.kind === "user"
    ? comment.authorKind === "user" && comment.authorUserId === actor.userId
    : comment.authorKind === "api" &&
        comment.authorTokenId === actor.apiTokenId;
}

/**
 * The author may delete a Comment, an `owner` or `admin` any Comment of the
 * Project, a Reviewer's Reply included, and so may any token holding
 * `comments:write` for the Projects it covers: the transport checks the scope.
 */
export function canDeleteComment(
  comment: CommentAuthorship,
  editor: CommentEditorRights,
) {
  if (editor.actor.kind === "api") return true;
  const role = "role" in editor ? editor.role : null;
  return (
    canEditComment(comment, editor.actor) ||
    role === "owner" ||
    role === "admin"
  );
}

/**
 * What a Reviewer submitted stays theirs: in the dashboard, only an `owner`
 * or `admin` removes an Attachment of the Feedback itself.
 */
export function canRemoveFeedbackAttachment(role: string) {
  return role === "owner" || role === "admin";
}

/** The name a User is shown under once their account is deleted. */
export const DELETED_USER_NAME = "Deleted user";
