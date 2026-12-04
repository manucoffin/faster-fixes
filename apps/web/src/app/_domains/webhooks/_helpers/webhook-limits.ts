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
 * The prefix of a test Webhook event's public id. A test event is about no
 * Feedback, so it never loses its payload to a deletion.
 */
export const WEBHOOK_TEST_EVENT_ID_PREFIX = "evt_test_";

/**
 * How long one Attempt may take, connection, response headers and the
 * response excerpt included. A receiver acknowledges first and works later.
 */
export const WEBHOOK_ATTEMPT_TIMEOUT_MS = 10_000;

/** How much of a response body an Attempt keeps, in bytes. The rest is not read. */
export const WEBHOOK_RESPONSE_EXCERPT_BYTES = 1024;

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * The wait after each failed automatic Attempt, by the rank of the Attempt
 * that failed: after the first, 5 seconds, and so on. The first Attempt goes
 * at once, and the eighth failure has no wait after it: about 27 h 30 in all.
 */
export const WEBHOOK_ATTEMPT_RETRY_DELAYS_MS = [
  5 * SECOND_MS,
  5 * MINUTE_MS,
  30 * MINUTE_MS,
  2 * HOUR_MS,
  5 * HOUR_MS,
  10 * HOUR_MS,
  10 * HOUR_MS,
] as const;

/** The automatic Attempts a Delivery makes at most. */
export const WEBHOOK_ATTEMPT_MAX_COUNT =
  WEBHOOK_ATTEMPT_RETRY_DELAYS_MS.length + 1;

/**
 * How long an endpoint's Attempts may all fail, from the first failure of the
 * streak, before Faster Fixes disables it.
 */
export const WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS = 5 * DAY_MS;

/** Deliveries in flight to one endpoint. */
export const WEBHOOK_DELIVERY_CONCURRENCY_PER_ENDPOINT = 1;

/**
 * Deliveries in flight on the cloud, which shares the Free plan of the durable
 * function runner with the Integrations. Raised to the self-hosted ceiling
 * when that changes.
 */
export const WEBHOOK_DELIVERY_CONCURRENCY_CEILING_CLOUD = 2;

/** Deliveries in flight on a self-hosted instance. */
export const WEBHOOK_DELIVERY_CONCURRENCY_CEILING_SELF_HOSTED = 20;

/**
 * How long Deliveries, their Attempts and their Webhook events are kept, from
 * a Delivery's creation.
 */
export const WEBHOOK_DELIVERY_RETENTION_DAYS = 30;

export const WEBHOOK_DELIVERY_RETENTION_MS =
  WEBHOOK_DELIVERY_RETENTION_DAYS * DAY_MS;

/** How many Deliveries one page of an endpoint's Delivery log shows. */
export const WEBHOOK_DELIVERY_LOG_PAGE_SIZE = 50;
