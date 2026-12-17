import { auth } from "@/server/auth";
import { createMcpDiscoveryHandlers } from "@/server/auth/mcp-discovery";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

export const runtime = "nodejs";

// The root alias of the MCP server's protected resource document, for the
// clients that look for it at the root before the resource's own path.
const { protectedResource } = createMcpDiscoveryHandlers(
  auth,
  readMcpSignInFromEnv(),
);

export { protectedResource as GET, protectedResource as HEAD };
