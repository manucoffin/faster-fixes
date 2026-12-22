import { auth } from "@/server/auth";
import { createMcpDiscoveryHandlers } from "@/server/auth/mcp-discovery";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

export const runtime = "nodejs";

// The protected resource document of the MCP server (RFC 9728), which the
// `401` of `/api/mcp` names.
const { protectedResource } = createMcpDiscoveryHandlers(
  auth,
  readMcpSignInFromEnv(),
);

export { protectedResource as GET, protectedResource as HEAD };
