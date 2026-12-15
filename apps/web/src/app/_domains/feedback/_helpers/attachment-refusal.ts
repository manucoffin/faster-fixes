import { BadRequestError, ConflictError } from "@/server/errors/domain-errors";

// Why an id of a list cannot be attached, told apart by every transport.

export type AttachmentRefusalCode =
  | "attachment_not_found"
  | "attachment_not_ready"
  | "attachment_already_attached";

const REFUSAL_DETAILS: Record<AttachmentRefusalCode, string> = {
  attachment_not_found: "No Attachment with this id was uploaded by you.",
  attachment_not_ready:
    "This Attachment is still uploading. Complete its upload first.",
  attachment_already_attached:
    "This Attachment is already attached. An Attachment attaches once.",
};

/** One id of a list that cannot be attached, at `index` in that list. */
export class AttachmentNotAttachableError extends BadRequestError {
  readonly reason: AttachmentRefusalCode;
  readonly index: number;

  constructor(reason: AttachmentRefusalCode, index: number) {
    super(REFUSAL_DETAILS[reason]);
    this.name = "AttachmentNotAttachableError";
    this.reason = reason;
    this.index = index;
  }
}

/**
 * An id of one item's `attachments` that cannot be attached, in a batch where
 * each item carries its own list: `itemIndex` says which item.
 */
export class BatchItemAttachmentError extends AttachmentNotAttachableError {
  readonly itemIndex: number;

  constructor(refusal: AttachmentNotAttachableError, itemIndex: number) {
    super(refusal.reason, refusal.index);
    this.name = "BatchItemAttachmentError";
    this.itemIndex = itemIndex;
  }
}

/**
 * Removing this Attachment alone would leave its Comment with neither a body
 * nor an Attachment: the caller deletes the Comment instead.
 */
export class CommentWouldBeEmptyError extends ConflictError {
  constructor() {
    super(
      "This is the last Attachment of a Comment with no body. Delete the Comment instead.",
    );
    this.name = "CommentWouldBeEmptyError";
  }
}
