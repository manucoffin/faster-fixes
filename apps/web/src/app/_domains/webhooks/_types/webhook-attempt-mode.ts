/**
 * How an Attempt is run: `automatic` by the durable Delivery function,
 * `manual` for a redelivery, `test` for the test event.
 */
export type WebhookAttemptMode = "automatic" | "manual" | "test";
