// The fixed limits of Webhook endpoints, their Signing secrets and their
// Webhook events, each a named constant so changing one is a one-line change.

/**
 * The most Webhook endpoints an Organization has on the cloud, Disabled ones
 * included. Not a Plan limit, so it never becomes a countable resource; a
 * self-hosted instance has no ceiling.
 */
export const WEBHOOK_ENDPOINT_CEILING = 20;

/**
 * How long a replaced Signing secret stays valid after a rotation, so a
 * receiver can deploy the new one with no rejected request (ADR-0033).
 */
export const SIGNING_SECRET_OVERLAP_MS = 24 * 60 * 60 * 1000;

/** The prefix of every Signing secret, as Standard Webhooks writes it (ADR-0033). */
export const SIGNING_SECRET_PREFIX = "whsec_";

/** The longest description an endpoint takes, so a row stays readable. */
export const WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH = 200;

/**
 * The largest Webhook event payload, in bytes of its UTF-8 JSON text. Above
 * it, the size fallback removes whole fields rather than drop the event.
 */
export const WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES = 1_048_576;

/**
 * How long the Screenshot URL of a Webhook event stays valid, from its
 * publication: the whole retry window. Seven days is also the longest life a
 * presigned URL can have on S3-compatible storage. Never signed again, so a
 * redelivery after it carries a dead URL.
 */
export const WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS = 7 * 24 * 60 * 60;

/** The prefix of a Webhook event's public id. Only the prefix is a contract. */
export const WEBHOOK_EVENT_ID_PREFIX = "evt_";

/**
 * How long one Attempt may take, connection, response headers and the
 * response excerpt included. A receiver acknowledges first and works later.
 */
export const WEBHOOK_ATTEMPT_TIMEOUT_MS = 10_000;

/** How much of a response body an Attempt keeps, in bytes. The rest is not read. */
export const WEBHOOK_RESPONSE_EXCERPT_BYTES = 1024;
