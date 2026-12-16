import { BadRequestError } from "@/server/errors/domain-errors";

import { LABELS_PER_FEEDBACK } from "./feedback-label";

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

/**
 * `label_not_found`: an id of the Labels given is no Label of the Feedback's
 * Organization. `index` is its place in the list as sent.
 */
export class LabelNotFoundError extends BadRequestError {
  readonly reason = "label_not_found" as const;
  readonly field = "labels" as const;

  constructor(readonly index: number) {
    super("No Label of this Organization has this id.");
    this.name = "LabelNotFoundError";
  }
}

/** More distinct Labels than one Feedback may carry. */
export class TooManyLabelsError extends BadRequestError {
  readonly field = "labels" as const;
  readonly limit = LABELS_PER_FEEDBACK;

  constructor() {
    super(`A Feedback carries ${LABELS_PER_FEEDBACK} labels at most.`);
    this.name = "TooManyLabelsError";
  }
}

/** A refusal of a triage field the services tell apart. */
export type TriageRefusal =
  | AssigneeNotFoundError
  | LabelNotFoundError
  | TooManyLabelsError;

export function isTriageRefusal(error: unknown): error is TriageRefusal {
  return (
    error instanceof AssigneeNotFoundError ||
    error instanceof LabelNotFoundError ||
    error instanceof TooManyLabelsError
  );
}

/**
 * A triage field of one item of a batch that cannot take the value given:
 * `itemIndex` says which item, `refusal` why.
 */
export class BatchItemTriageError extends BadRequestError {
  constructor(
    readonly refusal: TriageRefusal,
    readonly itemIndex: number,
  ) {
    super(refusal.message);
    this.name = "BatchItemTriageError";
  }
}
