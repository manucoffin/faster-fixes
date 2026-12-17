import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";
import { jwt } from "better-auth/plugins";

import { MCP_CONNECTION_SCOPES, type McpSignIn } from "../mcp-sign-in";

type McpAuthorizationServerOptions = {
  signIn: McpSignIn;
  /**
   * Fetches a client's metadata document. Its address comes from a stranger,
   * so production passes the fetcher of `@better-auth/cimd/node`, which pins
   * a public address and follows no redirect, never a bare `fetch`.
   */
  fetchClientMetadataResource: ClientMetadataResourceFetch;
};

/**
 * Better Auth as the authorization server of the MCP server (ADR-0042): the
 * `jwt` plugin signs the access tokens, `mcp` is the OAuth provider and the
 * protected resource, and `cimd` registers a client by its Client ID Metadata
 * Document only, with no registration endpoint.
 */
export function mcpAuthorizationServerPlugins({
  signIn,
  fetchClientMetadataResource,
}: McpAuthorizationServerOptions) {
  return [
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/login",
      consentPage: "/mcp/consent",
      resource: signIn.resource,
      scopes: ["offline_access", ...MCP_CONNECTION_SCOPES],
      resources: [
        {
          identifier: signIn.resource,
          name: "Faster Fixes MCP server",
          // Without `offline_access` here a refresh neither rotates the token
          // nor restarts its 30 days.
          allowedScopes: [...MCP_CONNECTION_SCOPES, "offline_access"],
        },
      ],
      // The configuration is the source of truth: a row left by an earlier
      // configuration is replaced at start.
      resourceSeedMode: "overwrite",
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ];
}

/**
 * The `jwt` plugin's own `/token` path hands a session's JWT to the browser:
 * nothing here needs it, so it is not served.
 */
export const MCP_AUTHORIZATION_SERVER_DISABLED_PATHS = ["/token"];
