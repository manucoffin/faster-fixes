import type { ResourceLimitMetadata } from "@/server/auth/subscription/denial";
import { ForbiddenError } from "@/server/errors/domain-errors";

/** An API token restricted to some Projects asks to create one. */
export class FullProjectCoverageRequiredError extends ForbiddenError {
  constructor() {
    super(
      "Creating a Project requires an API token that covers every Project of the Organization.",
    );
    this.name = "FullProjectCoverageRequiredError";
  }
}

/**
 * The Organization holds as many Projects as its Plan allows. It carries the
 * Plan denial the dashboard read before the check moved here, so `reason` and
 * `metadata` keep their shape.
 */
export class ProjectsCeilingReachedError extends ForbiddenError {
  readonly reason = "RESOURCE_LIMIT_EXCEEDED" as const;
  readonly metadata: ResourceLimitMetadata;

  constructor(metadata: ResourceLimitMetadata) {
    super(
      `You've reached the projects limit for your plan (${metadata.current}/${metadata.limit}). Upgrade to get more.`,
    );
    this.name = "ProjectsCeilingReachedError";
    this.metadata = metadata;
  }
}
