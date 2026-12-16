import {
  AssigneeNotFoundError,
  LabelNotFoundError,
  TooManyLabelsError,
} from "@/app/_domains/feedback";

import { ProblemError } from "../problem-error";

function fieldRefusal(pointer: string, code: string, detail: string) {
  return new ProblemError({
    status: 400,
    code: "validation_failed",
    detail: "The request is invalid. See `errors` for each faulty field.",
    errors: [{ pointer, code, detail }],
  });
}

/**
 * The one place the refusals of the triage fields become a status and a code
 * (ADR-0012), each a field error on its pointer under `base`, such as
 * `#/items/3` for an item of an import. Anything else is rethrown for the
 * app's error handler.
 */
export function rethrowTriageRefusal(error: unknown, base = "#"): never {
  if (error instanceof AssigneeNotFoundError) {
    throw fieldRefusal(
      `${base}/${error.field}`,
      error.reason,
      "No Member of the Organization has this id.",
    );
  }
  if (error instanceof LabelNotFoundError) {
    throw fieldRefusal(
      `${base}/${error.field}/${error.index}`,
      error.reason,
      "No Label of the Organization has this id.",
    );
  }
  if (error instanceof TooManyLabelsError) {
    // The same code as the schema's own limits: an ordinary validation error.
    throw fieldRefusal(
      `${base}/${error.field}`,
      "too_big",
      `A Feedback carries ${error.limit} Labels at most.`,
    );
  }
  throw error;
}
