// What removing one Attachment alone does: an Attachment of the Feedback or
// of a Comment with something left goes on its own; the last file of a
// Comment with no text cannot, since the Comment would be empty, and the
// Member is sent to delete the Comment instead.

type AttachmentRemoval = "remove" | "delete_comment";

export function getAttachmentRemoval(
  parent:
    | { kind: "feedback" }
    | { kind: "comment"; body: string; attachmentCount: number },
): AttachmentRemoval {
  if (parent.kind === "feedback") return "remove";
  return parent.body.trim().length === 0 && parent.attachmentCount <= 1
    ? "delete_comment"
    : "remove";
}
