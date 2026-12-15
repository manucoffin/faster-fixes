import { createHash } from "node:crypto";

import { z } from "@hono/zod-openapi";
import { defineMiddleware } from "hono/handler";

import type { AuthenticatedApiToken } from "../api-tokens/find-api-token";
import type { ApiV2Env } from "./create-api-v2-app";
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey,
  type StoredResponse,
} from "./idempotency-key-store";
import { problemResponse } from "./problem";

export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
export const IDEMPOTENT_REPLAYED_HEADER = "Idempotent-Replayed";

const IDEMPOTENCY_KEY_MAX_LENGTH = 255;

/** The response headers a replay restores; the others are per request. */
const STORED_HEADERS = ["content-type", "location"];

/** The header as an operation declares it, for the OpenAPI document. */
export const IdempotencyKeyHeaderSchema = z.object({
  // Documentation only: the middleware validates the key before the route.
  [IDEMPOTENCY_KEY_HEADER]: z
    .string()
    .min(1)
    .max(IDEMPOTENCY_KEY_MAX_LENGTH)
    .optional()
    .openapi({
      description: `A unique value, such as a UUID, that makes the request safe to retry for 24 hours: a retry with the same key and the same body replays the first response, marked \`${IDEMPOTENT_REPLAYED_HEADER}: true\`, without acting twice. The same key with another body answers \`422\` \`idempotency_key_reused\`; while the first request runs, \`409\` \`idempotency_request_in_progress\`. A \`401\`, \`429\` or \`5xx\` is not kept, so the key can be retried. Keys are scoped to the API token. 1 to ${IDEMPOTENCY_KEY_MAX_LENGTH} visible ASCII characters.`,
      example: "5f0c3a8e-7f0b-4c55-9d43-0a8c2b1e9f6d",
    }),
});

function isValidKey(key: string) {
  return (
    key.length >= 1 &&
    key.length <= IDEMPOTENCY_KEY_MAX_LENGTH &&
    /^[\x21-\x7e]+$/.test(key)
  );
}

/** Answers that a retry must be able to redo, so they are never replayed. */
function isRetryable(status: number) {
  return status === 401 || status === 429 || status >= 500;
}

function fingerprintOf(method: string, path: string, body: string) {
  return createHash("sha256")
    .update(`${method}\n${path}\n${body}`)
    .digest("hex");
}

function replay(response: StoredResponse) {
  return new Response(response.body, {
    status: response.status,
    headers: { ...response.headers, [IDEMPOTENT_REPLAYED_HEADER]: "true" },
  });
}

/**
 * Honours `Idempotency-Key` on a v2 `POST` (ADR-0037): the first request with
 * a key runs and its answer is kept 24 hours, per API token; a retry with the
 * same request gets that answer back unchanged instead of acting twice. Runs
 * after authentication and the request budget, so a `401` or `429` never
 * takes a key.
 */
export const honourIdempotencyKey = defineMiddleware<ApiV2Env>(
  async (c, next) => {
    const key = c.req.header(IDEMPOTENCY_KEY_HEADER);
    // Unset on a request that needs no token (the document, an unknown route).
    const apiToken = c.get("apiToken") as AuthenticatedApiToken | undefined;
    if (c.req.method !== "POST" || key === undefined || !apiToken) {
      return next();
    }

    if (!isValidKey(key)) {
      return problemResponse({
        status: 400,
        code: "validation_failed",
        detail: "The request is invalid. See `errors` for each faulty field.",
        errors: [
          {
            pointer: `header:${IDEMPOTENCY_KEY_HEADER}`,
            code: "invalid_idempotency_key",
            detail: `The key must be 1 to ${IDEMPOTENCY_KEY_MAX_LENGTH} visible ASCII characters.`,
          },
        ],
        requestId: c.get("requestId"),
      });
    }

    // Hono caches the body, so the route's validator reads it again.
    const fingerprint = fingerprintOf(
      c.req.method,
      c.req.path,
      await c.req.text(),
    );
    const claim = await claimIdempotencyKey({
      tokenId: apiToken.id,
      key,
      fingerprint,
    });

    if (!claim.claimed) {
      const { record } = claim;
      if (record.fingerprint !== fingerprint) {
        return problemResponse({
          status: 422,
          code: "idempotency_key_reused",
          detail: `This ${IDEMPOTENCY_KEY_HEADER} was sent in the last 24 hours with another request. Send a new key for a new request.`,
          requestId: c.get("requestId"),
        });
      }
      if (record.state === "running") {
        return problemResponse({
          status: 409,
          code: "idempotency_request_in_progress",
          detail: `A request with this ${IDEMPOTENCY_KEY_HEADER} is still running. Retry once it has answered.`,
          requestId: c.get("requestId"),
        });
      }
      return replay(record.response);
    }

    try {
      await next();
    } catch (error) {
      await releaseIdempotencyKey(apiToken.id, key);
      throw error;
    }

    if (isRetryable(c.res.status)) {
      await releaseIdempotencyKey(apiToken.id, key);
      return;
    }

    const headers: Record<string, string> = {};
    for (const name of STORED_HEADERS) {
      const value = c.res.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    try {
      await completeIdempotencyKey(apiToken.id, key, {
        status: c.res.status,
        headers,
        body: await c.res.clone().text(),
      });
    } catch (error) {
      // The request has acted: freeing the key would let a retry act twice,
      // so it stays running and retries answer `409` until it expires.
      console.error(
        `Failed to store the response of Idempotency-Key ${key}:`,
        error,
      );
    }
  },
);
