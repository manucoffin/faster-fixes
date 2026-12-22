import { ConflictError, ForbiddenError } from "@/server/errors/domain-errors";

import { LABELS_PER_ORGANIZATION } from "./feedback-label";

// Why a Label cannot be created or changed, told apart by every transport.

/** `label_name_taken`: another Label of the Organization has this name, whatever the case. */
export class LabelNameTakenError extends ConflictError {
  readonly reason = "label_name_taken" as const;
  readonly field = "name" as const;

  constructor(readonly label: { id: string; name: string }) {
    super(`A label named "${label.name}" already exists.`);
    this.name = "LabelNameTakenError";
  }
}

/** `limit_reached`: the Organization holds as many Labels as it may. */
export class LabelLimitReachedError extends ForbiddenError {
  readonly reason = "limit_reached" as const;
  readonly resource = "labels" as const;
  readonly limit = LABELS_PER_ORGANIZATION;

  constructor(readonly current: number) {
    super(
      `This organization has ${LABELS_PER_ORGANIZATION} labels, the most it can have. Delete one to create another.`,
    );
    this.name = "LabelLimitReachedError";
  }
}

/**
 * `full_project_coverage_required`: an API token restricted to some Projects
 * asks to change the list every Project shares.
 */
export class LabelsCoverageRequiredError extends ForbiddenError {
  readonly reason = "full_project_coverage_required" as const;

  constructor() {
    super(
      "Changing the Labels requires an API token that covers every Project of the Organization.",
    );
    this.name = "LabelsCoverageRequiredError";
  }
}
