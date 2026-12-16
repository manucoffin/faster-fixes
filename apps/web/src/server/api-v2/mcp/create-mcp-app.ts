import { randomUUID } from "node:crypto";

import { createMcpHandler } from "@modelcontextprotocol/server";
import { Hono } from "hono";

import { unauthorizedProblem } from "../create-api-v2-app";
import { problemResponse } from "../problem";
import type { AuthenticateMcpCaller } from "./authenticate-mcp-caller";
import { createMcpServer } from "./create-mcp-server";
import { readDefaultProject } from "./default-project";

export const MCP_PATH = "/api/mcp";

type McpEnv = { Variables: { requestId: string } };

/**
 * The MCP server at `/api/mcp` (ADR-0041), outside `/api/v2` and its OpenAPI
 * document. One address serves revision `2026-07-28` and the legacy ones,
 * with no session: every request is served by a fresh server built for its
 * caller. `authenticate` is the one step that knows the credential.
 */
export function createMcpApp(authenticate: AuthenticateMcpCaller) {
  const app = new Hono<McpEnv>();

  app.use(MCP_PATH, async (c, next) => {
    const id = randomUUID();
    c.set("requestId", id);
    await next();
    c.res.headers.set("X-Request-Id", id);
  });

  app.post(MCP_PATH, async (c) => {
    const requestId = c.get("requestId");
    const caller = await authenticate(c.req.raw);
    if (!caller) return unauthorizedProblem(requestId);

    const defaultProject = readDefaultProject(c.req.url);
    const handler = createMcpHandler(
      () => createMcpServer({ caller, requestId, defaultProject }),
      {
        onerror: (error) => console.error("[mcp]", { requestId, error }),
      },
    );
    return handler.fetch(c.req.raw);
  });

  // Without sessions there is no stream to open with `GET` and none to end
  // with `DELETE`.
  app.all(MCP_PATH, (c) =>
    problemResponse({
      status: 405,
      code: "method_not_allowed",
      detail: `${c.req.method} is not served on this path. Allowed: POST.`,
      requestId: c.get("requestId"),
      headers: { Allow: "POST" },
    }),
  );

  return app;
}
