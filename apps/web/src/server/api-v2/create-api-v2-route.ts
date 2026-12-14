import { createRoute, type RouteConfig } from "@hono/zod-openapi";

/**
 * The API token scopes a v2 route may require: one `read` / `write` pair per
 * resource, `comments:reply`, and the two legacy scopes kept on the tokens
 * that hold them (ADR-0038).
 */
export type ApiV2Scope =
  | "feedbacks:read"
  | "feedbacks:write"
  | "projects:read"
  | "projects:write"
  | "reviewers:read"
  | "reviewers:write"
  | "webhooks:read"
  | "webhooks:write"
  | "comments:read"
  | "comments:write"
  | "comments:reply"
  | "feedbacks:update_status"
  | "feedbacks:create";

/** One tag per resource: the group of the operation in the reference. */
export const API_V2_TAGS = [
  {
    name: "Token",
    description: "The API token a request authenticates with.",
  },
] as const;

type ApiV2Tag = (typeof API_V2_TAGS)[number]["name"];

export const BEARER_AUTH_SCHEME = "bearerAuth";

type ApiV2RouteConfig = Omit<
  RouteConfig,
  "security" | "tags" | "operationId" | "summary" | "description"
> & {
  operationId: string;
  summary: string;
  description: string;
  tags: [ApiV2Tag];
  /**
   * Any one of these lets a token call the operation; an empty list lets any
   * token call it. The only declaration of the route's scopes: it becomes the
   * operation's `security` in the OpenAPI document, which the scope check
   * reads back from the route.
   */
  scopes: readonly ApiV2Scope[];
};

/**
 * Declares a v2 route. The metadata the reference needs (`operationId`,
 * summary, description, one tag, scopes) is required by the type, so a route
 * cannot be registered without it.
 */
export function createApiV2Route<
  P extends string,
  R extends ApiV2RouteConfig & { path: P },
>({ scopes, ...route }: R) {
  return createRoute({
    ...route,
    // OpenAPI 3.1 lets a non-OAuth scheme list the roles it requires, and
    // alternative requirement objects mean "any one of".
    security:
      scopes.length === 0
        ? [{ [BEARER_AUTH_SCHEME]: [] }]
        : scopes.map((scope) => ({ [BEARER_AUTH_SCHEME]: [scope] })),
  });
}
