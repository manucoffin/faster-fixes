// Does @modelcontextprotocol/hono (peer hono ^4) run on the installed Hono 5?
import { createMcpHonoApp } from "@modelcontextprotocol/hono";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";

const mcp = createMcpHandler(
  () => new McpServer({ name: "adapter-check", version: "0.0.0" }),
);
const app = createMcpHonoApp({ allowedHosts: ["localhost"] });
app.all("/mcp", (c) =>
  mcp.fetch(c.req.raw, { parsedBody: c.get("parsedBody") }),
);
const res = await app.request("http://localhost/mcp", {
  method: "POST",
  headers: {
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "x", version: "0" },
    },
  }),
});
console.log(
  res.status,
  res.headers.get("content-type"),
  (await res.text()).slice(0, 160),
);
