import { getStorageObjectUrl } from "@/server/storage/objects";

import type { ActorOf } from "../_types/actor";
import type { AttachmentLink } from "../_types/attachment-link";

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
  /** A signed read forcing a download, `null` while `uploading` or unsigned. */
  url: string | null;
  urlExpiresAt: Date | null;
};

/** An Attachment as read, its file not signed. */
export function toAttachmentRead(row: AttachmentRow): AttachmentRead {
  return {
    url: null,
    urlExpiresAt: null,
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

/**
 * An Attachment with a signed read of its file valid `expiresIn` seconds: a
 * download under its name with the type the server recorded, never one
 * guessed from the bytes. An `uploading` one has nothing to read.
 */
export async function toSignedAttachmentRead(
  row: AttachmentRow,
  expiresIn: number,
): Promise<AttachmentRead> {
  const read = toAttachmentRead(row);
  if (read.state !== "ready") return read;

  const urlExpiresAt = new Date(Date.now() + expiresIn * 1000);
  const url = await getStorageObjectUrl(
    { key: getAttachmentObjectKey(row) },
    expiresIn,
    { download: { filename: row.filename, contentType: row.contentType } },
  );
  return { ...read, url, urlExpiresAt };
}

/** The ready Attachments of a parent, oldest first, as a read selects them. */
export const parentAttachmentsSelect = {
  where: { state: "ready" },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  select: attachmentReadSelect,
};

type UploaderColumns = {
  uploaderKind: string;
  uploaderUserId: string | null;
  uploaderReviewerId: string | null;
  uploaderTokenId: string | null;
};

/** Whether this very uploader reserved the row, as `uploaderWhere` matches it. */
export function isUploadedBy(
  row: UploaderColumns,
  uploader: AttachmentUploader,
) {
  switch (uploader.kind) {
    case "user":
      return (
        row.uploaderKind === "user" && row.uploaderUserId === uploader.userId
      );
    case "reviewer":
      return (
        row.uploaderKind === "reviewer" &&
        row.uploaderReviewerId === uploader.reviewerId
      );
    case "api":
      return (
        row.uploaderKind === "api" &&
        row.uploaderTokenId === uploader.apiTokenId
      );
  }
}

/**
 * The names of a parent's ready Attachments, oldest first: what an email
 * says of them, since it carries neither a file nor a URL.
 */
export const parentAttachmentNamesSelect = {
  where: { state: "ready" },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  select: { filename: true },
};

/**
 * The `ready` Attachments of a parent as a product surface draws them, each
 * signed for `expiresIn` seconds. An `uploading` row has no file and is left
 * out.
 */
export async function toAttachmentLinks(
  rows: AttachmentRow[],
  expiresIn: number,
): Promise<AttachmentLink[]> {
  const reads = await Promise.all(
    rows.map((row) => toSignedAttachmentRead(row, expiresIn)),
  );
  return reads.flatMap(({ id, filename, contentType, size, url }) =>
    url === null ? [] : [{ id, filename, contentType, size, url }],
  );
}
