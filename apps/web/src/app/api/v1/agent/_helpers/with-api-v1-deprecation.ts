import {
  API_V1_MIGRATION_GUIDE_URL,
  type ApiV1Deprecation,
  getApiV1Deprecation,
} from "@/app/_constants/api-v1-deprecation";

/**
 * `Deprecation` is an RFC 9745 structured-field Date (`@` and Unix seconds),
 * `Sunset` an RFC 8594 HTTP-date, and the `Link` points to the migration guide.
 */
export function getApiV1DeprecationHeaders({
  deprecatedAt,
  sunsetAt,
}: ApiV1Deprecation): Record<string, string> {
  return {
    Deprecation: `@${Math.floor(deprecatedAt.getTime() / 1000)}`,
    Sunset: sunsetAt.toUTCString(),
    Link: `<${API_V1_MIGRATION_GUIDE_URL}>; rel="deprecation"; type="text/html"`,
  };
}

/**
 * Wraps a handler of one of the five v1 operations so that every response it
 * returns, errors included, announces the end of v1 once the dates are set.
 * The Widget and Video review routes under `/api/v1` are never wrapped.
 */
export function withApiV1Deprecation<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    const response = await handler(...args);
    const deprecation = getApiV1Deprecation();
    if (!deprecation) return response;

    for (const [name, value] of Object.entries(
      getApiV1DeprecationHeaders(deprecation),
    )) {
      response.headers.set(name, value);
    }
    return response;
  };
}
