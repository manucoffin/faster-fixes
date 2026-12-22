import {
  LabelLimitReachedError,
  LabelNameTakenError,
  LabelsCoverageRequiredError,
} from "@/app/_domains/feedback";

import { ProblemError } from "../problem-error";

/**
 * The one place the refusals of the Label services become a status and a
 * code (ADR-0012), shared by every Label operation. Anything else is
 * rethrown for the app's error handler.
 */
export function rethrowLabelRefusal(error: unknown): never {
  if (error instanceof LabelsCoverageRequiredError) {
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail:
        "The Labels are shared by every Project of the Organization, so changing them requires an API token that covers every Project. This token is restricted to a chosen list.",
    });
  }
  if (error instanceof LabelNameTakenError) {
    const { id, name } = error.label;
    throw new ProblemError({
      status: 409,
      code: error.reason,
      detail:
        "Another Label of the Organization has this name, whatever the case. Use that Label, named in `label`.",
      extensions: { label: { id, name } },
    });
  }
  if (error instanceof LabelLimitReachedError) {
    const { resource, limit, current } = error;
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail: `The Organization holds ${current} Labels, the most it can have. Delete a Label to create another.`,
      extensions: { resource, limit, current },
    });
  }
  throw error;
}
