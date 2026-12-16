import "server-only";

/**
 * The switch an operator turns v1 off with (ADR-0035): REST API v1 and
 * Payload version 1 of the Webhook endpoints together. On unless it is
 * `false`; the first commit after `Sunset` inverts that default.
 */
export function isApiV1Enabled(): boolean {
  return process.env.API_V1_ENABLED !== "false";
}
