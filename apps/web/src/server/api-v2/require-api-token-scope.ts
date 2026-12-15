import { defineMiddleware } from "hono/handler";

import {
  type ApiTokenScope,
  hasApiTokenScope,
} from "../api-tokens/has-api-token-scope";
import type { ApiV2Env } from "./create-api-v2-app";
import { problemResponse } from "./problem";

type SecurityRequirement = Record<string, string[]>;

/**
 * The scope check of a v2 route, built from the operation's `security`, the
 * declaration the OpenAPI document publishes: the token passes when it holds
 * the scope of any one requirement, and any token passes a requirement that
 * names no scope.
 */
export function requireApiTokenScope(security: SecurityRequirement[]) {
  const alternatives = security.map(
    (requirement) => Object.values(requirement).flat() as ApiTokenScope[],
  );

  return defineMiddleware<ApiV2Env>(async (c, next) => {
    const { scopes } = c.get("apiToken");
    const allowed = alternatives.some((required) =>
      required.every((scope) => hasApiTokenScope(scopes, scope)),
    );
    if (allowed) return next();

    const missing = alternatives.map((required) => required.join(" and "));
    return problemResponse({
      status: 403,
      code: "insufficient_scope",
      detail:
        missing.length === 1
          ? `This operation requires the \`${missing[0]}\` scope, which the API token does not hold.`
          : `This operation requires one of the scopes ${missing.map((scope) => `\`${scope}\``).join(", ")}, which the API token does not hold.`,
      requestId: c.get("requestId"),
    });
  });
}
