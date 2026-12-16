import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { WEBHOOK_PAYLOAD_VERSION_ENDED_MESSAGE } from "./is-webhook-payload-version-ended";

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

/**
 * `payload_version_ended`: a version 1 endpoint cannot be enabled while
 * REST API v1 is turned off.
 */
export class WebhookPayloadVersionEndedError extends ConflictError {
  readonly reason = "payload_version_ended" as const;

  constructor() {
    super(WEBHOOK_PAYLOAD_VERSION_ENDED_MESSAGE);
    this.name = "WebhookPayloadVersionEndedError";
  }
}

/**
 * No overlap is open, so there is no previous Signing secret to expire. A
 * conflict for the dashboard; the API answers `404`, the resource being
 * absent.
 */
export class WebhookPreviousSigningSecretNotFoundError extends ConflictError {
  constructor() {
    super("There is no previous signing secret to expire.");
    this.name = "WebhookPreviousSigningSecretNotFoundError";
  }
}

/**
 * A test event type the endpoint is not registered for, asked through the
 * API, which keeps to the endpoint's own types.
 */
export class WebhookTestEventTypeNotRegisteredError extends BadRequestError {
  constructor(readonly type: string) {
    super(`The Webhook endpoint is not registered for ${type}.`);
    this.name = "WebhookTestEventTypeNotRegisteredError";
  }
}
