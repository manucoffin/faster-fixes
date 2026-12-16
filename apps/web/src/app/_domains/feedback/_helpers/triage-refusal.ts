import { BadRequestError } from "@/server/errors/domain-errors";

// Why a triage field of a Feedback cannot take the value given, told apart by
// every transport.

/** `member_not_found`: the assignee is no Member of the Feedback's Organization. */
export class AssigneeNotFoundError extends BadRequestError {
  readonly reason = "member_not_found" as const;
  readonly field = "assignee" as const;

  constructor() {
    super("No Member of this Organization has this id.");
    this.name = "AssigneeNotFoundError";
  }
}
