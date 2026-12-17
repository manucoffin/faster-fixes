import { createMcpAccessTokenVerifier } from "@/server/auth/mcp-access-token";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

import {
  authenticateWithApiToken,
  createAuthenticateMcpCaller,
  createAuthenticateWithMcpConnection,
} from "./authenticate-mcp-caller";
import { createMcpApp } from "./create-mcp-app";
import { prismaMcpConnectionStore } from "./prisma-mcp-connection-store";

const signIn = readMcpSignInFromEnv();

/**
 * The MCP server, authenticated with an API token or, where this instance
 * offers sign-in, with an MCP connection; it tells a client with no
 * credential where to sign in.
 */
export const mcpApp = createMcpApp(
  createAuthenticateMcpCaller({
    apiToken: authenticateWithApiToken,
    mcpConnection: signIn
      ? createAuthenticateWithMcpConnection({
          verifyAccessToken: createMcpAccessTokenVerifier({
            // Imported at the first access token: an API token never needs
            // the authorization server.
            auth: async () => (await import("@/server/auth")).auth,
            signIn,
          }),
          store: prismaMcpConnectionStore,
        })
      : null,
  }),
  readMcpSignInFromEnv,
);
