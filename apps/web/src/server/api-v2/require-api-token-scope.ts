import { defineMiddleware } from "hono/handler";

import {
  type ApiTokenScope,
  hasApiTokenScope,
} from "../api-tokens/has-api-token-scope";
import type { ApiV2Env } from "./create-api-v2-app";
import { problemResponse } from "./problem";

export type SecurityRequirement = Record<string, string[]>;

function alternativesOf(security: SecurityRequirement[]) {
  return security.map(
    (requirement) => Object.values(requirement).flat() as ApiTokenScope[],
  );
}

/**
 * Whether `scopes` satisfy an operation's `security`: every scope of any one
 * requirement, and any scopes at all for a requirement that names none.
 */
export function holdsRequiredScopes(
  scopes: string[],
  security: SecurityRequirement[],
) {
  return alternativesOf(security).some((required) =>
    required.every((scope) => hasApiTokenScope(scopes, scope)),
  );
}

/** Names what the token lacks: one scope, scopes needed together, or alternatives. */
function describeMissing(alternatives: ApiTokenScope[][]) {
  if (alternatives.length > 1) {
    return `one of the scopes ${alternatives.map((required) => `\`${required.join(" and ")}\``).join(", ")}`;
  }
  const required = alternatives[0] ?? [];
  if (required.length > 1) {
    return `the scopes ${required.map((scope) => `\`${scope}\``).join(" and ")} together`;
  }
  return `the \`${required[0]}\` scope`;
}

/**
 * The scope check of a v2 route, built from the operation's `security`, the
 * declaration the OpenAPI document publishes: the token passes when it holds
 * every scope of any one requirement, and any token passes a requirement that
 * names no scope.
 */
export function requireApiTokenScope(security: SecurityRequirement[]) {
  const alternatives = alternativesOf(security);

  return defineMiddleware<ApiV2Env>(async (c, next) => {
    if (holdsRequiredScopes(c.get("apiToken").scopes, security)) return next();

    return problemResponse({
      status: 403,
      code: "insufficient_scope",
      detail: `This operation requires ${describeMissing(alternatives)}, which the API token does not hold.`,
      requestId: c.get("requestId"),
    });
  });
}
