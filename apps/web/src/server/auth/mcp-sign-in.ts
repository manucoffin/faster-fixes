import type { ApiTokenScope } from "@/server/api-tokens/has-api-token-scope";

/** Where the MCP server is served, below the app's base URL. */
export const MCP_RESOURCE_PATH = "/api/mcp";

const PROTECTED_RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource";

/**
 * The scopes an MCP connection may hold: those of API tokens that a tool
 * uses, so no webhook scope.
 */
export const MCP_CONNECTION_SCOPES = [
  "feedbacks:read",
  "comments:read",
  "projects:read",
  "reviewers:read",
  "feedbacks:write",
  "comments:write",
  "comments:reply",
  "projects:write",
  "reviewers:write",
] as const satisfies readonly ApiTokenScope[];

/**
 * Where sign-in to the MCP server is offered: the base URL, the resource the
 * access tokens are bound to, and the document a challenge names.
 */
export type McpSignIn = {
  baseUrl: string;
  resource: string;
  resourceMetadataUrl: string;
};

/**
 * Sign-in is offered when the base URL is HTTPS or on a loopback host, the
 * only places OAuth can finish safely. `null` elsewhere: the API token stays
 * the only way in.
 */
export function readMcpSignIn(baseUrl: string | undefined): McpSignIn | null {
  if (!baseUrl) return null;
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return null;
  }
  const isLoopback =
    url.hostname === "localhost" ||
    url.hostname === "[::1]" ||
    /^127(\.\d{1,3}){3}$/.test(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
    return null;
  }

  const origin = url.origin;
  return {
    baseUrl: origin,
    resource: `${origin}${MCP_RESOURCE_PATH}`,
    resourceMetadataUrl: `${origin}${PROTECTED_RESOURCE_METADATA_PATH}${MCP_RESOURCE_PATH}`,
  };
}

/** The app's base URL, read as the integrations read it, without throwing. */
export function readMcpSignInFromEnv() {
  return readMcpSignIn(process.env.BETTER_AUTH_URL ?? process.env.BASE_URL);
}
