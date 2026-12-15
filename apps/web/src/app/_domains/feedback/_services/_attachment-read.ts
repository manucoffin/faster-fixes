import type { ActorOf } from "../_types/actor";

// What the Attachment services share: who may upload, how an uploader is
// stored and matched, where the file is kept, and the shape they read back.

/** The Actors that upload an Attachment, as the authors of a Comment. */
export type AttachmentUploader =
  | ActorOf<"user">
  | ActorOf<"reviewer">
  | ActorOf<"api">;

/** The uploader as the columns of a new row. */
export function toUploaderColumns(uploader: AttachmentUploader) {
  return {
    uploaderKind: uploader.kind,
    uploaderUserId: uploader.kind === "user" ? uploader.userId : null,
    uploaderReviewerId:
      uploader.kind === "reviewer" ? uploader.reviewerId : null,
    uploaderTokenId: uploader.kind === "api" ? uploader.apiTokenId : null,
  };
}

/** Matches the rows this very uploader reserved, and no other's. */
export function uploaderWhere(uploader: AttachmentUploader) {
  switch (uploader.kind) {
    case "user":
      return { uploaderKind: "user", uploaderUserId: uploader.userId };
    case "reviewer":
      return {
        uploaderKind: "reviewer",
        uploaderReviewerId: uploader.reviewerId,
      };
    case "api":
      return { uploaderKind: "api", uploaderTokenId: uploader.apiTokenId };
  }
}

/** Where an Attachment's file is stored: one key per Attachment, never reused. */
export function getAttachmentObjectKey(attachment: {
  organizationId: string;
  id: string;
}) {
  return `attachments/${attachment.organizationId}/${attachment.id}/file`;
}

export const attachmentReadSelect = {
  id: true,
  organizationId: true,
  filename: true,
  contentType: true,
  size: true,
  state: true,
  feedbackId: true,
  commentId: true,
  comment: { select: { feedbackId: true } },
  createdAt: true,
  updatedAt: true,
} as const;

type AttachmentRow = {
  id: string;
  organizationId: string;
  filename: string;
  contentType: string;
  size: number;
  state: string;
  feedbackId: string | null;
  commentId: string | null;
  comment: { feedbackId: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

/** An Attachment as every transport reads it. */
export type AttachmentRead = Omit<
  AttachmentRow,
  "comment" | "state" | "organizationId"
> & {
  state: "uploading" | "ready";
  /** The Feedback it hangs under, directly or through its Comment. */
  feedbackId: string | null;
};

export function toAttachmentRead(row: AttachmentRow): AttachmentRead {
  return {
    id: row.id,
    filename: row.filename,
    contentType: row.contentType,
    size: row.size,
    state: row.state === "ready" ? "ready" : "uploading",
    feedbackId: row.feedbackId ?? row.comment?.feedbackId ?? null,
    commentId: row.commentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
