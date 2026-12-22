import { ProtocolError } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";

import type { Instance } from "./instance";

export type PackageInfo = { name: string; version: string };

function unreachable(error: unknown) {
  const reason = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: `The Faster Fixes instance could not be reached: ${reason}. Try the call again.`,
      },
    ],
  };
}

/**
 * The stdio server one client connection is served by. It defines no tool:
 * the list, the calls and the instructions are the instance's, relayed as
 * they are, so a token with more scopes sees more tools with no release.
 */
export async function createBridgeServer(
  instance: Instance,
  { version }: PackageInfo,
) {
  // The instructions are read once, at the opening; an instance not reached
  // yet leaves them out rather than failing the connection.
  const instructions = await instance
    .client()
    .then((client) => client.getInstructions())
    .catch(() => undefined);

  const bridge = new McpServer(
    { name: "faster-fixes", version },
    { instructions, capabilities: { tools: { listChanged: false } } },
  );

  bridge.server.setRequestHandler("tools/list", async (request) => {
    const client = await instance.client();
    const { tools, nextCursor } = await client.listTools(
      request.params?.cursor ? { cursor: request.params.cursor } : undefined,
    );
    return nextCursor ? { tools, nextCursor } : { tools };
  });

  bridge.server.setRequestHandler("tools/call", async (request) => {
    try {
      const client = await instance.client();
      return await client.callTool({
        name: request.params.name,
        arguments: request.params.arguments,
      });
    } catch (error) {
      // The instance answered, with an unknown tool or bad arguments: the
      // client gets that answer. Anything else is a failure to reach it.
      if (error instanceof ProtocolError) throw error;
      return unreachable(error);
    }
  });

  return bridge;
}
