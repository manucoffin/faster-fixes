import { BadRequestError } from "@/server/errors/domain-errors";

type NotEditableField = "name" | "email";

/**
 * `reviewer_not_editable`: the patch sets the name or an address of a
 * Reviewer of a Video, whose browser claimed the name and who sets their
 * address themself, or of the import Reviewer, whom the next import finds by
 * name. Removing the address of a Reviewer of a Video is not refused. Names
 * the fields refused.
 */
export class ReviewerNotEditableError extends BadRequestError {
  readonly reason = "reviewer_not_editable" as const;

  readonly fields: NotEditableField[];

  constructor(fields: NotEditableField[]) {
    super(
      "The name of this reviewer cannot be changed, and no email address can be set for them.",
    );
    this.fields = fields;
  }
}
