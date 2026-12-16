import { BadRequestError } from "@/server/errors/domain-errors";

type NotEditableField = "name" | "email";

/**
 * `reviewer_not_editable`: the patch sets the name or the address of a
 * Reviewer of a Video, whose browser claimed the name, or of the import
 * Reviewer, whom the next import finds by name. Names the fields refused.
 */
export class ReviewerNotEditableError extends BadRequestError {
  readonly reason = "reviewer_not_editable" as const;

  readonly fields: NotEditableField[];

  constructor(fields: NotEditableField[]) {
    super(
      "The name and email address of this reviewer cannot be changed. Only deactivating and restoring are possible.",
    );
    this.fields = fields;
  }
}
