/**
 * The dates of the end of REST API v1 (ADR-0035), the one place that holds
 * them: the v1 headers, the tokens page and the docs all read them here.
 *
 * `null` until the commit of the production day sets both: until then nothing
 * announces the end. `sunsetAt` is `deprecatedAt` plus twelve months, and a
 * postponement only ever moves it later, three months at a time.
 */
export type ApiV1Deprecation = {
  deprecatedAt: Date;
  sunsetAt: Date;
};

const API_V1_DEPRECATION: ApiV1Deprecation | null = null;

export function getApiV1Deprecation(): ApiV1Deprecation | null {
  return API_V1_DEPRECATION;
}

/** On the cloud's docs, since a self-hosted instance serves none. */
export const API_V1_MIGRATION_GUIDE_URL =
  "https://www.faster-fixes.com/docs/api-reference/migrate-from-v1";
