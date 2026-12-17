import { inngest } from "@/server/inngest";
import { purgeMcpConnections } from "./purge-mcp-connections";

/**
 * Every day, deletes the MCP connections that are over and the expired
 * refresh tokens. A thin shell: the purge service decides what goes.
 */
export const purgeEndedMcpConnections = inngest.createFunction(
  {
    id: "purge-ended-mcp-connections",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 15 4 * * *" }],
  },
  async ({ step }) =>
    step.run("purge-mcp-connections", () => purgeMcpConnections()),
);
