import { HTTPException } from "hono/http-exception";

import {
  DomainError,
  type DomainErrorCode,
} from "@/server/errors/domain-errors";

import { type ProblemInit, problemResponse } from "./problem";
import { ProblemError } from "./problem-error";

/**
 * The v2 half of the domain error mapping (ADR-0012): the one place a
 * `DomainError` becomes a status and a `code`.
 */
const PROBLEM_BY_DOMAIN_CODE: Record<
  DomainErrorCode,
  { status: number; code: string }
> = {
  BAD_REQUEST: { status: 400, code: "bad_request" },
  FORBIDDEN: { status: 403, code: "forbidden" },
  NOT_FOUND: { status: 404, code: "not_found" },
  CONFLICT: { status: 409, code: "conflict" },
  PRECONDITION_FAILED: { status: 412, code: "precondition_failed" },
};

/**
 * Turns anything thrown below the app into the problem it answers: a
 * `ProblemError` as it states, a domain error at its mapped status, the
 * request-shape errors Hono raises (`400` unreadable JSON, `415` body not
 * JSON), and everything else as a `500` that says nothing of its cause.
 */
export function describeProblem(
  error: unknown,
  requestId: string,
): ProblemInit {
  if (error instanceof ProblemError) {
    return {
      status: error.status,
      code: error.code,
      detail: error.message,
      errors: error.errors,
      extensions: error.extensions,
      headers: error.headers,
      requestId,
    };
  }

  if (error instanceof DomainError) {
    const { status, code } = PROBLEM_BY_DOMAIN_CODE[error.code];
    return { status, code, detail: error.message, requestId };
  }

  if (error instanceof HTTPException && error.status === 415) {
    return {
      status: 415,
      code: "unsupported_media_type",
      detail: "The request body must be JSON, sent as `application/json`.",
      requestId,
    };
  }

  // Hono's body validator raises a 400 when the body cannot be parsed, or the
  // Content-Type header lists several types.
  if (error instanceof HTTPException && error.status === 400) {
    return {
      status: 400,
      code: "invalid_json",
      detail: "The request body could not be read as JSON.",
      requestId,
    };
  }

  // The error goes in its own argument: nested in an object, the dev log
  // serialises it as `{}` and loses its message and stack.
  console.error(`[api-v2] unhandled error, request ${requestId}:`, error);
  return {
    status: 500,
    code: "internal_error",
    detail: `Something went wrong on our side. Quote request ${requestId} when contacting support.`,
    requestId,
  };
}

/** The problem response of anything thrown below the app. */
export function errorProblem(error: unknown, requestId: string): Response {
  return problemResponse(describeProblem(error, requestId));
}
