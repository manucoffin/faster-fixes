"use client";

import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { KeyRound, Plug } from "lucide-react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { AgentTokensSection } from "./agent-tokens/agent-tokens-section.client";
import { McpConnectionsSection } from "./mcp-connections/mcp-connections-section.client";

const DEFAULT_TAB = "api-tokens";

const LINK_CLASS_NAME =
  "text-primary underline underline-offset-4 hover:text-primary/80";

type ApiKeysTabsProps = {
  /** Read on the server: `API_V1_ENABLED` is not exposed to the client. */
  apiV1Ended: boolean;
  /** The MCP server's URL, or null where sign-in over MCP is not offered. */
  mcpServerUrl: string | null;
};

export function ApiKeysTabs({ apiV1Ended, mcpServerUrl }: ApiKeysTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault(DEFAULT_TAB),
  );

  // An instance without sign-in over MCP has no MCP connections tab: an
  // address naming it, or any unknown tab, opens API tokens.
  const shownTab =
    tab === "mcp-connections" && mcpServerUrl !== null ? tab : DEFAULT_TAB;

  return (
    <Tabs value={shownTab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="api-tokens">API tokens</TabsTrigger>
        {mcpServerUrl !== null && (
          <TabsTrigger value="mcp-connections">MCP connections</TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="api-tokens" className="mt-6">
        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <KeyRound className="size-6 shrink-0" />
              API tokens
            </span>
          }
          description={
            <>
              Tokens for the REST API, autonomous agents, CI, scripts, the npm
              bridge and MCP clients that cannot sign in.{" "}
              <Link
                href="/docs/api-reference/overview"
                className={LINK_CLASS_NAME}
              >
                REST API docs
              </Link>
              {" · "}
              <Link href="/docs/mcp/setup" className={LINK_CLASS_NAME}>
                MCP setup guide
              </Link>
            </>
          }
          cardTitle="API tokens"
          cardClassName="lg:max-w-lg"
        >
          <AgentTokensSection apiV1Ended={apiV1Ended} />
        </DashboardSection>
      </TabsContent>

      {mcpServerUrl !== null && (
        <TabsContent value="mcp-connections" className="mt-6">
          <DashboardSection
            title={
              <span className="flex items-center gap-2.5">
                <Plug className="size-6 shrink-0" />
                MCP connections
              </span>
            }
            description={
              <>
                Add the server&apos;s URL to your MCP client and sign in. The
                client acts as you, with the permissions you choose. For
                autonomous agents, CI, Cursor or the npm bridge, use an API
                token.{" "}
                <Link href="/docs/mcp/setup" className={LINK_CLASS_NAME}>
                  MCP setup guide
                </Link>
              </>
            }
            cardTitle="MCP connections"
            cardClassName="lg:max-w-lg"
          >
            <McpConnectionsSection mcpServerUrl={mcpServerUrl} />
          </DashboardSection>
        </TabsContent>
      )}
    </Tabs>
  );
}
