import { randomUUID } from "node:crypto";

import { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import { defineMiddleware } from "hono/handler";
import { matchedRoutes } from "hono/route";

import { chargeRequestBudget } from "./charge-request-budget";
import { errorProblem } from "./error-problem";
import { honourIdempotencyKey } from "./honour-idempotency-key";
import {
  BEARER_AUTH_SCHEME,
  RATE_LIMIT_HEADER_COMPONENTS,
} from "./create-api-v2-route";
import {
  type AuthenticatedApiToken,
  findApiToken,
} from "../api-tokens/find-api-token";
import {
  OPENAPI_DOCUMENT_CONFIG,
  OPENAPI_DOCUMENT_PATH,
} from "./openapi-document";
import { type ApiCaller, apiCallerOf } from "./api-caller";
import { problemResponse } from "./problem";
import { updateApiTokenLastUsed } from "./update-api-token-last-used";
import { validationProblem } from "./validation-problem";

export const API_V2_BASE_PATH = "/api/v2";

export type ApiV2Env = {
  Variables: {
    requestId: string;
    apiToken: AuthenticatedApiToken;
    /** The same token as the caller the operations shared with MCP take. */
    caller: ApiCaller;
  };
};

const ROUTABLE_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

const requestId = defineMiddleware<ApiV2Env>(async (c, next) => {
  const id = randomUUID();
  c.set("requestId", id);
  await next();
  c.res.headers.set("X-Request-Id", id);
});

/**
 * Hono runs `use` middlewares before it knows whether a route will answer, so
 * this one steps aside for a path no route serves: an unknown route answers
 * `404` or `405` whoever asks.
 */
function hasRouteHandler(c: Context) {
  return matchedRoutes(c).some((route) => route.method !== "ALL");
}

/** The `401` of a request without a usable API token, shared with MCP. */
export function unauthorizedProblem(requestId: string) {
  return problemResponse({
    status: 401,
    code: "unauthorized",
    detail:
      "The API token is missing, unknown, revoked or expired. Send it as `Authorization: Bearer <token>`.",
    requestId,
    headers: { "WWW-Authenticate": "Bearer" },
  });
}

const authenticate = defineMiddleware<ApiV2Env>(async (c, next) => {
  if (!hasRouteHandler(c)) return next();
  // The document is public: a client reads it before it holds a token.
  if (c.req.path === `${API_V2_BASE_PATH}${OPENAPI_DOCUMENT_PATH}`) {
    return next();
  }

  const apiToken = await findApiToken(c.req.header("Authorization"));
  if (!apiToken) {
    return unauthorizedProblem(c.get("requestId"));
  }

  // Not awaited: the stamp is usage telemetry, and a slow or failing write on
  // it must not slow down or fail the request it describes.
  updateApiTokenLastUsed(apiToken.id).catch(() => {});

  c.set("apiToken", apiToken);
  c.set("caller", apiCallerOf(apiToken));
  return next();
});

/** The methods some route serves on this path, for a `405` and its `Allow`. */
function allowedMethodsFor(app: OpenAPIHono<ApiV2Env>, path: string) {
  const methods = new Set<string>();
  for (const route of app.routes) {
    if (!ROUTABLE_METHODS.includes(route.method)) continue;
    const pattern = route.path
      .split("/")
      .map((segment) =>
        segment.startsWith(":")
          ? "[^/]+"
          : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      )
      .join("/");
    if (new RegExp(`^${pattern}/?$`).test(path)) methods.add(route.method);
  }
  return [...methods];
}

/**
 * The v2 app without its routes: request id, problem responses for every
 * error, Bearer authentication, the request budget and `Idempotency-Key`, in
 * the order a request meets them, plus
 * the OpenAPI document at `/openapi.json`, generated from whatever routes are
 * registered on the returned app.
 */
export function createApiV2App() {
  const app = new OpenAPIHono<ApiV2Env>({
    defaultHook: (result, c) => {
      if (result.success) return;
      return validationProblem(
        result.target,
        result.error,
        // The validator hands the raw input over, though the hook type omits it.
        "data" in result ? result.data : undefined,
        c.get("requestId"),
      );
    },
  }).basePath(API_V2_BASE_PATH);

  app.openAPIRegistry.registerComponent("securitySchemes", BEARER_AUTH_SCHEME, {
    type: "http",
    scheme: "bearer",
    description: "An API token, created in the dashboard.",
  });

  for (const [name, header] of Object.entries(RATE_LIMIT_HEADER_COMPONENTS)) {
    app.openAPIRegistry.registerComponent("headers", name, header);
  }

  app.use(
    "*",
    requestId,
    authenticate,
    chargeRequestBudget,
    honourIdempotencyKey,
  );

  app.doc31(OPENAPI_DOCUMENT_PATH, OPENAPI_DOCUMENT_CONFIG);

  app.notFound((c) => {
    const allowed = allowedMethodsFor(app, c.req.path);
    if (allowed.length > 0) {
      return problemResponse({
        status: 405,
        code: "method_not_allowed",
        detail: `${c.req.method} is not served on this path. Allowed: ${allowed.join(", ")}.`,
        requestId: c.get("requestId"),
        headers: { Allow: allowed.join(", ") },
      });
    }
    return problemResponse({
      status: 404,
      code: "not_found",
      detail: "No operation is served at this path.",
      requestId: c.get("requestId"),
    });
  });

  app.onError((error, c) => errorProblem(error, c.get("requestId")));

  return app;
}
