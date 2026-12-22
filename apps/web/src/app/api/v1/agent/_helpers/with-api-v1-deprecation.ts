import {
  API_V1_MIGRATION_GUIDE_URL,
  type ApiV1Deprecation,
  formatApiV1Day,
  getApiV1Deprecation,
} from "@/app/_constants/api-v1-deprecation";
import { isApiV1Enabled } from "@/server/api-tokens/is-api-v1-enabled";
import { agentError } from "./agent-error";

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
 * The `error` of the `410` once v1 is turned off. `@fasterfixes/mcp` 0.x shows
 * it to its user as it is, so it says what to do on its own.
 */
export function getApiV1GoneMessage(
  deprecation: ApiV1Deprecation | null,
): string {
  const ended = deprecation
    ? `REST API v1 ended on ${formatApiV1Day(deprecation.sunsetAt)}.`
    : "REST API v1 has ended.";
  return `${ended} Upgrade to @fasterfixes/mcp 1.x, or call /api/v2 instead. The migration guide is at ${API_V1_MIGRATION_GUIDE_URL}.`;
}

/**
 * Wraps a handler of one of the five v1 operations so that every response it
 * returns, errors included, announces the end of v1 once the dates are set,
 * and so that v1 answers `410` once `API_V1_ENABLED` turns it off.
 * The Widget and Video review routes under `/api/v1` are never wrapped.
 */
export function withApiV1Deprecation<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    const deprecation = getApiV1Deprecation();
    // Before the handler, so the token is never looked at once v1 is off.
    const response = isApiV1Enabled()
      ? await handler(...args)
      : agentError(getApiV1GoneMessage(deprecation), "GONE", 410);
    if (!deprecation) return response;

    for (const [name, value] of Object.entries(
      getApiV1DeprecationHeaders(deprecation),
    )) {
      response.headers.set(name, value);
    }
    return response;
  };
}
