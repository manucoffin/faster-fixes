import {
  WebhookEndpointLimitReachedError,
  WebhookEndpointUrlRefusedError,
  WebhookEventTypeRefusedError,
  WebhookPayloadVersionEndedError,
  WebhookPreviousSigningSecretNotFoundError,
  WebhookProjectNotFoundError,
  WebhooksCoverageRequiredError,
  WebhooksFeatureUnavailableError,
  WebhooksNotConfiguredError,
} from "@/app/_domains/webhooks";

import { ProblemError } from "../problem-error";

const URL_REFUSAL_CODE = {
  invalid: "invalid_url",
  httpsRequired: "https_required",
  credentials: "url_credentials_refused",
  privateAddress: "private_address",
} as const satisfies Record<WebhookEndpointUrlRefusedError["reason"], string>;

function fieldRefusal(pointer: string, code: string, detail: string) {
  return new ProblemError({
    status: 400,
    code: "validation_failed",
    detail: "The request is invalid. See `errors` for each faulty field.",
    errors: [{ pointer, code, detail }],
  });
}

/**
 * The one place the refusals of the webhook services become a status and a
 * code (ADR-0012), shared by every Webhook endpoint operation. Anything else
 * is rethrown for the app's error handler.
 */
export function rethrowWebhookRefusal(error: unknown): never {
  if (error instanceof WebhooksCoverageRequiredError) {
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail:
        "A Webhook endpoint receives Feedback of every Project it covers, so reaching endpoints requires an API token that covers every Project. This token is restricted to a chosen list.",
    });
  }
  if (error instanceof WebhooksFeatureUnavailableError) {
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail:
        "The Organization's Plan does not include webhooks. Webhook endpoints can still be read and deleted.",
    });
  }
  if (error instanceof WebhookEndpointLimitReachedError) {
    const { resource, limit, current } = error;
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail: `The Organization holds ${current} Webhook endpoints, the most it can have. Delete one to create another.`,
      extensions: { resource, limit, current },
    });
  }
  if (error instanceof WebhooksNotConfiguredError) {
    throw new ProblemError({
      status: 503,
      code: error.reason,
      detail:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing. The instance's operator sets `WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY` to enable them.",
    });
  }
  if (error instanceof WebhookPayloadVersionEndedError) {
    throw new ProblemError({
      status: 409,
      code: error.reason,
      detail:
        "Payload version 1 ended with API v1, so this endpoint cannot be enabled. Create a version 2 endpoint instead.",
    });
  }
  if (error instanceof WebhookPreviousSigningSecretNotFoundError) {
    throw new ProblemError({
      status: 404,
      code: "not_found",
      detail:
        "No overlap is open, so the Webhook endpoint has no previous Signing secret to expire.",
    });
  }
  if (error instanceof WebhookEndpointUrlRefusedError) {
    throw fieldRefusal("#/url", URL_REFUSAL_CODE[error.reason], error.message);
  }
  if (error instanceof WebhookProjectNotFoundError) {
    throw fieldRefusal(
      `#/projects/${error.index}`,
      error.reason,
      "No Project of the Organization has this id.",
    );
  }
  if (error instanceof WebhookEventTypeRefusedError) {
    throw fieldRefusal(
      `#/event_types/${error.index}`,
      "invalid_value",
      error.message,
    );
  }
  throw error;
}
