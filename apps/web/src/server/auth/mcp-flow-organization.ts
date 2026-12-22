import { createHash } from "node:crypto";

/** How long a flow's choice is kept: as long as the provider's signed query. */
export const MCP_FLOW_ORGANIZATION_MAX_AGE_SECONDS = 10 * 60;

/**
 * The cookie that holds the Organization a flow connects, one per flow: its
 * name is a hash of the flow's PKCE challenge, so two flows in one browser
 * each keep their own. The session's active Organization is never written.
 * Not signed: the membership is checked again when it is read.
 */
export function mcpFlowOrganizationCookieName(codeChallenge: string) {
  const hash = createHash("sha256")
    .update(codeChallenge)
    .digest("base64url")
    .slice(0, 22);
  return `ff_mcp_org_${hash}`;
}

/** The PKCE challenge of a flow's query, `null` when it carries none. */
export function readCodeChallenge(query: string | URLSearchParams) {
  const params = typeof query === "string" ? new URLSearchParams(query) : query;
  const codeChallenge = params.get("code_challenge");
  // An empty value is no challenge.
  if (!codeChallenge) return null;
  return codeChallenge;
}

/**
 * The Organization picked for the flow of `query`, as its cookie names it in
 * `cookies`. Unchecked: the reader checks it against the memberships.
 */
export function readPickedOrganizationId(
  query: URLSearchParams,
  cookies: { get: (name: string) => { value: string } | undefined },
) {
  const codeChallenge = readCodeChallenge(query);
  if (!codeChallenge) return null;
  return (
    cookies.get(mcpFlowOrganizationCookieName(codeChallenge))?.value ?? null
  );
}
