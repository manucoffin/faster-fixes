/**
 * The dates of the end of REST API v1 (ADR-0035), the one place that holds
 * them: the v1 headers, the tokens page and the docs all read them here.
 *
 * `null` until the commit of the production day sets both: until then nothing
 * announces the end. `sunsetAt` is `deprecatedAt` plus twelve months, and a
 * postponement only ever moves it later, three months at a time.
 *
 * The same commit publishes the blog post that announces the end:
 * `src/api-v1-deprecation-post.test.ts` fails until it does.
 */
export type ApiV1Deprecation = {
  deprecatedAt: Date;
  sunsetAt: Date;
};

const API_V1_DEPRECATION: ApiV1Deprecation | null = null;

export function getApiV1Deprecation(): ApiV1Deprecation | null {
  return API_V1_DEPRECATION;
}

/**
 * The removal of v1's code from the repository, six months after `Sunset`.
 * Until then an operator can turn v1 back on with `API_V1_ENABLED=true`.
 */
export function getApiV1RemovalDate({ sunsetAt }: ApiV1Deprecation): Date {
  const removal = new Date(sunsetAt);
  removal.setUTCMonth(removal.getUTCMonth() + 6);
  return removal;
}

/** On the cloud's docs, since a self-hosted instance serves none. */
export const API_V1_MIGRATION_GUIDE_URL =
  "https://www.faster-fixes.com/docs/api-reference/migrate-from-v1";

/** A date of the end of v1 as every surface writes it: "January 12, 2028". */
export function formatApiV1Day(date: Date): string {
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
