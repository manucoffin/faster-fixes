import { auth } from "@/server/auth";
import { createMcpDiscoveryHandlers } from "@/server/auth/mcp-discovery";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

export const runtime = "nodejs";

// The authorization server document (RFC 8414) at the address its issuer,
// `<base>/api/auth`, implies.
const { authorizationServer } = createMcpDiscoveryHandlers(
  auth,
  readMcpSignInFromEnv(),
);

export { authorizationServer as GET };
