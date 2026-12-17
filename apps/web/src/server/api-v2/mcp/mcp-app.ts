import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

import { authenticateWithApiToken } from "./authenticate-mcp-caller";
import { createMcpApp } from "./create-mcp-app";

/**
 * The MCP server, authenticated with an API token, which tells a client with
 * no credential where to sign in.
 */
export const mcpApp = createMcpApp(
  authenticateWithApiToken,
  readMcpSignInFromEnv,
);
