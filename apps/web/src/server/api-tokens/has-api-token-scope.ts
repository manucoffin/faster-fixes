/**
 * The scopes an API token may hold: one `read` / `write` pair per resource,
 * `comments:reply`, and the two legacy scopes kept on the tokens that hold
 * them (ADR-0038).
 */
export type ApiTokenScope =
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

// The legacy write scopes are narrow slices of `feedbacks:write`: the pair
// satisfies them, they never satisfy the pair.
const SATISFIED_BY: Partial<Record<ApiTokenScope, ApiTokenScope[]>> = {
  "feedbacks:update_status": ["feedbacks:write"],
  "feedbacks:create": ["feedbacks:write"],
};

/** The one scope check of v1 and v2: does the token hold `required`? */
export function hasApiTokenScope(
  tokenScopes: readonly string[],
  required: ApiTokenScope,
): boolean {
  if (tokenScopes.includes(required)) return true;
  return (SATISFIED_BY[required] ?? []).some((scope) =>
    tokenScopes.includes(scope),
  );
}
