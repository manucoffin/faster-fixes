import type { Prisma } from "@workspace/db/types";

import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import {
  parentAttachmentsSelect,
  toAttachmentRead,
  toSignedAttachmentRead,
} from "./_attachment-read";

// The Comment as an API caller reads it, both visibilities, shared by the
// list and the single read.

/** The row a Comment read needs, its User author tested for membership of `organizationId`. */
export function commentReadSelect(organizationId: string) {
  return {
    id: true,
    feedbackId: true,
    visibility: true,
    body: true,
    editedAt: true,
    notifiedAt: true,
    createdAt: true,
    updatedAt: true,
    authorKind: true,
    authorName: true,
    authorClientName: true,
    authorUserId: true,
    authorReviewerId: true,
    authorTokenId: true,
    authorUser: {
      select: {
        name: true,
        // A User who left the Organization reads as gone: the kept copy.
        members: { where: { organizationId }, select: { id: true }, take: 1 },
      },
    },
    authorReviewer: { select: { name: true } },
    authorToken: { select: { name: true } },
    attachments: parentAttachmentsSelect,
  } satisfies Prisma.CommentSelect;
}

type CommentReadRow = Prisma.CommentGetPayload<{
  select: ReturnType<typeof commentReadSelect>;
}>;

/**
 * A Comment with its author as an Actor: the id of the record behind it,
 * `null` once that record is gone, and the current name while it exists (for
 * a User, while still a Member), the copy kept at writing otherwise. A User
 * author keeps the MCP client they wrote through, `null` from the dashboard. Its
 * Attachments carry a signed read valid `attachmentUrlExpiresIn` seconds, or
 * none when it is `null`.
 */
export async function toCommentRead(
  row: CommentReadRow,
  attachmentUrlExpiresIn: number | null,
) {
  return {
    id: row.id,
    feedbackId: row.feedbackId,
    visibility: CommentVisibilityEnum.parse(row.visibility),
    body: row.body,
    author: toCommentAuthor(row),
    attachments: await Promise.all(
      row.attachments.map((attachment) =>
        attachmentUrlExpiresIn === null
          ? toAttachmentRead(attachment)
          : toSignedAttachmentRead(attachment, attachmentUrlExpiresIn),
      ),
    ),
    editedAt: row.editedAt,
    notifiedAt: row.notifiedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toCommentAuthor(row: CommentReadRow) {
  const kind = CommentAuthorKindEnum.parse(row.authorKind);
  switch (kind) {
    case "user": {
      const isMember = (row.authorUser?.members.length ?? 0) > 0;
      return {
        kind,
        id: row.authorUserId,
        name: (isMember ? row.authorUser?.name : null) ?? row.authorName,
        clientName: row.authorClientName,
      };
    }
    case "reviewer":
      return {
        kind,
        id: row.authorReviewerId,
        name: row.authorReviewer?.name ?? row.authorName,
      };
    case "api":
      return {
        kind,
        id: row.authorTokenId,
        name: row.authorToken?.name ?? row.authorName,
      };
  }
}

export type CommentRead = Awaited<ReturnType<typeof toCommentRead>>;
