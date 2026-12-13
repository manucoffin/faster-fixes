// Throwaway probe for the wayfinder ticket "Try the MCP handler inside the Hono
// app mounted in Next.js". Never merged.
import { createHash, randomBytes } from "node:crypto";

import {
  createMcpHandler,
  McpServer,
  type AuthInfo,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { z } from "zod";

const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function createProbeServer({ era, authInfo, requestInfo }: McpRequestContext) {
  const server = new McpServer({
    name: "faster-fixes-probe",
    version: "0.0.0",
  });
  const defaultProject = requestInfo
    ? new URL(requestInfo.url).searchParams.get("project")
    : null;

  server.registerTool(
    "whoami",
    {
      description: "Reports what the tool handler sees of the request.",
      annotations: { readOnlyHint: true },
    },
    (ctx) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            era,
            factory_token: authInfo?.token ?? null,
            handler_token: ctx.http?.authInfo?.token ?? null,
            handler_scopes: ctx.http?.authInfo?.scopes ?? null,
            handler_sees_request: ctx.http?.req !== undefined,
            default_project: defaultProject,
            node: process.version,
            vercel: process.env.VERCEL ?? null,
          }),
        },
      ],
    }),
  );

  server.registerTool(
    "get_image",
    {
      description: "Returns an image of the requested size.",
      inputSchema: z.object({
        bytes: z.number().int().min(0).max(20_000_000).default(0),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ bytes }) => {
      const data =
        bytes === 0 ? ONE_PIXEL_PNG : randomBytes(bytes).toString("base64");
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              bytes,
              sha256: createHash("sha256").update(data).digest("hex"),
            }),
          },
          { type: "image", data, mimeType: "image/png" },
        ],
      };
    },
  );

  // Announced by scope, as the catalogue decision asks.
  if (authInfo?.scopes.includes("feedbacks:write")) {
    server.registerTool(
      "write_probe",
      {
        description: "Exists only for a token holding the write scope.",
        inputSchema: z.object({ note: z.string().min(1) }),
      },
      ({ note }) => ({ content: [{ type: "text", text: `noted: ${note}` }] }),
    );
  }

  return server;
}

const mcp = createMcpHandler(createProbeServer);

function readBearer(header: string | undefined): AuthInfo | null {
  const token = header?.match(/^Bearer (ff_(?:api|agent)_\S+)$/)?.[1];
  if (!token) return null;
  return {
    token,
    clientId: "probe",
    scopes: token.includes("readonly")
      ? ["feedbacks:read"]
      : ["feedbacks:read", "feedbacks:write"],
  };
}

export const probeApp = new Hono().basePath("/api");

probeApp.get("/v2/ping", (c) => c.json({ data: "pong" }));

probeApp.all("/mcp", (c) => {
  const authInfo = readBearer(c.req.header("authorization"));
  if (!authInfo) {
    return c.json({ code: "unauthorized" }, 401, {
      "WWW-Authenticate": "Bearer",
    });
  }
  return mcp.fetch(c.req.raw, { authInfo });
});
