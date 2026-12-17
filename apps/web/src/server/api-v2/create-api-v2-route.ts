import { createRoute, type RouteConfig } from "@hono/zod-openapi";

import type { ApiTokenScope } from "../api-tokens/has-api-token-scope";
import { RATE_LIMIT_HEADERS } from "./charge-request-budget";
import { RateLimitProblemSchema } from "./problem";
import { requireApiTokenScope } from "./require-api-token-scope";

/** One tag per resource: the group of the operation in the reference. */
export const API_V2_TAGS = [
  {
    name: "Activity",
    description:
      "What happened to each Feedback: every change, from what to what, when, and which Actor made it. Read only.",
  },
  {
    name: "Attachments",
    description:
      "Files added on purpose to a Feedback or a Comment, uploaded in three steps: create, send the bytes, complete.",
  },
  {
    name: "Comments",
    description:
      "The conversation of a Feedback: Internal notes, read by the Organization alone, and Replies, also read by its Reviewer.",
  },
  {
    name: "Feedback",
    description:
      "What a Reviewer reported on a page or a Video, and its Status.",
  },
  {
    name: "Label",
    description:
      "A named, coloured mark the team puts on a Feedback. One list per Organization, shared by its Projects, 100 Labels at most.",
  },
  {
    name: "Member",
    description:
      "A person of the Organization, with their Role: who a Feedback can be assigned to, and who wrote a Comment.",
  },
  {
    name: "Organization",
    description:
      "The Organization a token belongs to, its Plan, its ceilings and its request budget.",
  },
  {
    name: "Project",
    description:
      "One client's scope: at most one website with its Widget, its Videos, its Reviewers and their Feedback.",
  },
  {
    name: "Reviewer",
    description:
      "A person, or the import, giving Feedback on a Project: who they are, what brought them, and their Reviewer link.",
  },
  {
    name: "Token",
    description: "The API token a request authenticates with.",
  },
  {
    name: "Video",
    description:
      "A file uploaded into a Project for Reviewers to give Feedback on.",
  },
  {
    name: "Webhook endpoints",
    description:
      "A URL of the Organization that receives Webhook events, signed with its Signing secret.",
  },
] as const;

type ApiV2Tag = (typeof API_V2_TAGS)[number]["name"];

export const BEARER_AUTH_SCHEME = "bearerAuth";

/**
 * The `X-RateLimit-*` headers, registered once as components by the app: on
 * the cloud every authenticated response carries them.
 */
export const RATE_LIMIT_HEADER_COMPONENTS = {
  [RATE_LIMIT_HEADERS.limit]: {
    description:
      "The hourly ceiling of the counter the request was charged to: reads for a `GET`, writes otherwise. Absent on a self-hosted instance.",
    schema: { type: "integer" as const, example: 10000 },
  },
  [RATE_LIMIT_HEADERS.remaining]: {
    description:
      "Requests left on that counter in the current window. Absent on a self-hosted instance.",
    schema: { type: "integer" as const, example: 9873 },
  },
  [RATE_LIMIT_HEADERS.reset]: {
    description:
      "When the current window ends, in seconds since the Unix epoch. Absent on a self-hosted instance.",
    schema: { type: "integer" as const, example: 1797238800 },
  },
};

const rateLimitHeaderRefs = Object.fromEntries(
  Object.keys(RATE_LIMIT_HEADER_COMPONENTS).map((name) => [
    name,
    { $ref: `#/components/headers/${name}` },
  ]),
);

/** The `429` every authenticated operation may answer. */
const rateLimitedResponse = {
  description:
    "The Organization has used its request budget for this hour. Retry after `retry_after` seconds.",
  headers: {
    "Retry-After": {
      description: "Seconds to wait before retrying.",
      schema: { type: "integer" as const, example: 1800 },
    },
    ...rateLimitHeaderRefs,
  },
  content: {
    "application/problem+json": { schema: RateLimitProblemSchema },
  },
};

/**
 * The request budget's `429`, preceded by the route's own `429` when it has
 * one: a single status documents both, and both carry `retry_after`.
 */
function tooManyRequestsResponse(
  own: RouteConfig["responses"][string] | undefined,
) {
  if (!own || "$ref" in own) return rateLimitedResponse;
  return {
    ...rateLimitedResponse,
    description: `${own.description} Otherwise \`rate_limited\`: ${rateLimitedResponse.description}`,
  };
}

/** Adds the rate-limit headers to every response but the `401`, which is never charged. */
function withRateLimitHeaders(responses: RouteConfig["responses"]) {
  return Object.fromEntries(
    Object.entries(responses).map(([status, response]) => [
      status,
      status === "401" || "$ref" in response
        ? response
        : {
            ...response,
            headers: { ...rateLimitHeaderRefs, ...response.headers },
          },
    ]),
  );
}

type ApiV2RouteConfig = Omit<
  RouteConfig,
  "security" | "middleware" | "tags" | "operationId" | "summary" | "description"
> & {
  operationId: string;
  summary: string;
  description: string;
  tags: [ApiV2Tag];
  /**
   * Any one of these lets a token call the operation; an empty list lets any
   * token call it, and `{ all }` asks for every scope it lists at once. The
   * only declaration of the route's scopes: it becomes the operation's
   * `security` in the OpenAPI document, which the scope check reads back from
   * the route.
   */
  scopes: readonly ApiTokenScope[] | { all: readonly ApiTokenScope[] };
};

/**
 * The operation's `security`. OpenAPI 3.1 lets a non-OAuth scheme list the
 * roles it requires: the roles of one requirement object are all needed, and
 * alternative requirement objects mean "any one of".
 */
function securityOf(scopes: ApiV2RouteConfig["scopes"]) {
  if ("all" in scopes) return [{ [BEARER_AUTH_SCHEME]: [...scopes.all] }];
  if (scopes.length === 0) return [{ [BEARER_AUTH_SCHEME]: [] }];
  return scopes.map((scope) => ({ [BEARER_AUTH_SCHEME]: [scope] }));
}

/**
 * Declares a v2 route. The metadata the reference needs (`operationId`,
 * summary, description, one tag, scopes) is required by the type, so a route
 * cannot be registered without it.
 */
export function createApiV2Route<
  P extends string,
  R extends ApiV2RouteConfig & { path: P },
>({ scopes, ...route }: R) {
  const security = securityOf(scopes);

  return createRoute({
    ...route,
    // Typed as declared: the documentation-only additions change no body.
    responses: {
      ...withRateLimitHeaders(route.responses),
      429: tooManyRequestsResponse(route.responses[429]),
    } as R["responses"],
    security,
    middleware: [requireApiTokenScope(security)] as const,
  });
}
