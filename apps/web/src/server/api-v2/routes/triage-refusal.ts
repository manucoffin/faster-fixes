import { AssigneeNotFoundError } from "@/app/_domains/feedback";

import { ProblemError } from "../problem-error";

/**
 * The one place the refusals of the triage service become a status and a
 * code (ADR-0012), each a field error on its pointer. Anything else is
 * rethrown for the app's error handler.
 */
export function rethrowTriageRefusal(error: unknown): never {
  if (error instanceof AssigneeNotFoundError) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: [
        {
          pointer: `#/${error.field}`,
          code: error.reason,
          detail: "No Member of the Organization has this id.",
        },
      ],
    });
  }
  throw error;
}
