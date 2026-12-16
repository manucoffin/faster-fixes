import { authenticateWithApiToken } from "./authenticate-mcp-caller";
import { createMcpApp } from "./create-mcp-app";

/** The MCP server, authenticated with an API token. */
export const mcpApp = createMcpApp(authenticateWithApiToken);
