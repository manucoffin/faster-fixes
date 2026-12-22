import { NextResponse } from "next/server";

import type { AuthenticatedApiToken } from "@/server/api-tokens/find-api-token";

/**
 * Narrows the result of `requireAgentAuth`: a `NextResponse` is the
 * short-circuit the route returns as-is, anything else is the resolved token.
 */
export function isAuthFailure(
  result: AuthenticatedApiToken | NextResponse,
): result is NextResponse {
  return result instanceof NextResponse;
}
