import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";

/**
 * The refusals of the webhook management services an API caller tells apart.
 * Each keeps the transported code and the sentence the dashboard shows, and
 * adds the typed `reason` and fields the API turns into a `code`.
 */

/** `plan_feature_unavailable`: the Plan has no webhooks. */
export class WebhooksFeatureUnavailableError extends ForbiddenError {
  readonly reason = "plan_feature_unavailable" as const;

  constructor() {
    super("Webhooks are available on Pro and Agency.");
    this.name = "WebhooksFeatureUnavailableError";
  }
}

/** `webhooks_not_configured`: the Signing secret encryption key is missing. */
export class WebhooksNotConfiguredError extends PreconditionFailedError {
  readonly reason = "webhooks_not_configured" as const;

  constructor() {
    super(
      "Webhooks are not configured on this instance. Set WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY to enable them.",
    );
    this.name = "WebhooksNotConfiguredError";
  }
}

/** `limit_reached`: the Organization holds the most endpoints it can have. */
export class WebhookEndpointLimitReachedError extends ConflictError {
  readonly reason = "limit_reached" as const;
  readonly resource = "webhook_endpoints" as const;

  constructor(
    readonly limit: number,
    readonly current: number,
  ) {
    super(
      "This organization has the maximum number of webhook endpoints. Delete one before adding another.",
    );
    this.name = "WebhookEndpointLimitReachedError";
  }
}

/**
 * `project_not_found`: an id of an endpoint's chosen list is no Project of
 * the Organization. `index` is its place in the list given.
 */
export class WebhookProjectNotFoundError extends NotFoundError {
  readonly reason = "project_not_found" as const;

  constructor(readonly index: number) {
    super("Project not found.");
    this.name = "WebhookProjectNotFoundError";
  }
}

/**
 * A Webhook event type outside the catalogue of the endpoint's Payload
 * version. `index` is its place in the list given.
 */
export class WebhookEventTypeRefusedError extends BadRequestError {
  constructor(
    readonly index: number,
    message: string,
  ) {
    super(message);
    this.name = "WebhookEventTypeRefusedError";
  }
}
