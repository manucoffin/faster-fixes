// The fixed limits of Webhook endpoints and their Signing secrets, each a
// named constant so changing one is a one-line change.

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
