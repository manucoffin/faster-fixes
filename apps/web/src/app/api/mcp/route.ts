import { mcpApp } from "@/server/api-v2/mcp/mcp-app";

export const runtime = "nodejs";

const handle = (request: Request) => mcpApp.fetch(request);

export {
  handle as DELETE,
  handle as GET,
  handle as HEAD,
  handle as OPTIONS,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
