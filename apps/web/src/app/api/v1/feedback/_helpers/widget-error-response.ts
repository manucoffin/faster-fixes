import type { WidgetAccessRefusal } from "@/app/_domains/project/_services/widget-access";
import { DomainError } from "@/server/errors/domain-errors";
import { domainErrorResponse } from "@/server/errors/http-response";
import { NextResponse } from "next/server";

/**
 * The widget API's half of the domain error mapping (ADR 0012). The status
 * comes from the shared `domainErrorResponse`, the body does not: the published
 * widget contract is `{ error }` alone, and widgets already installed on
 * customer sites cannot be updated, so adding the helper's `code` field would
 * be a contract change. Anything that is not a `DomainError` yields `null` so
 * the route keeps its own 500 path.
 */
export function widgetErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof DomainError)) return null;

  const mapped = domainErrorResponse(error);
  if (!mapped) return null;

  return NextResponse.json({ error: error.message }, { status: mapped.status });
}

const ACCESS_REFUSALS = {
  unknown_project: { error: "Unauthorized", status: 401 },
  origin_not_allowed: { error: "Origin not allowed", status: 403 },
  origin_not_open: { error: "Origin not open", status: 403 },
  invalid_reviewer_token: { error: "Invalid reviewer token", status: 403 },
  rate_limited: { error: "Rate limit exceeded. Try again later.", status: 429 },
} as const satisfies Record<
  WidgetAccessRefusal,
  { error: string; status: number }
>;

/**
 * The answer to a refused Widget access check, in the published `{ error }`
 * contract every installed Widget already reads.
 */
export function widgetAccessRefusedResponse(
  refusal: WidgetAccessRefusal,
): NextResponse {
  const { error, status } = ACCESS_REFUSALS[refusal];
  return NextResponse.json({ error }, { status });
}
