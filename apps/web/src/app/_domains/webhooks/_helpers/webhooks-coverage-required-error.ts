import { ForbiddenError } from "@/server/errors/domain-errors";

/**
 * `full_project_coverage_required`: an API token restricted to some Projects
 * asks to reach Webhook endpoints, whose payloads carry Feedback of every
 * Project they cover.
 */
export class WebhooksCoverageRequiredError extends ForbiddenError {
  readonly reason = "full_project_coverage_required" as const;

  constructor() {
    super(
      "Webhook endpoints require an API token that covers every Project of the Organization.",
    );
    this.name = "WebhooksCoverageRequiredError";
  }
}
