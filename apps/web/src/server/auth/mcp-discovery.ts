import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";

import type { McpSignIn } from "./mcp-sign-in";

type AuthorizationServer = {
  handler: (request: Request) => Promise<Response>;
  api: { getOAuthServerConfig: (...args: never[]) => unknown };
};

const notFound = () => new Response(null, { status: 404 });

/**
 * The two discovery documents an MCP client reads after the challenge, served
 * outside `/api/auth`: the protected resource document (and its root alias)
 * and the authorization server document. With no sign-in on this instance
 * both answer `404`, so that no client starts a sign-in that cannot finish.
 */
export function createMcpDiscoveryHandlers(
  auth: AuthorizationServer | null,
  signIn: McpSignIn | null,
) {
  if (!auth || !signIn) {
    return { protectedResource: notFound, authorizationServer: notFound };
  }
  return {
    // The `mcp` plugin answers the protected resource document from the
    // auth handler, whatever the path's base.
    protectedResource: (request: Request) => auth.handler(request),
    authorizationServer: oauthProviderAuthServerMetadata(auth),
  };
}
