"use client";

import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { CopyButton } from "@workspace/ui/components/copy-button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertTriangle, Plug } from "lucide-react";
import { Fragment } from "react";
import { McpConnectionItem } from "./mcp-connection-item.client";

type McpConnectionsSectionProps = {
  /** The MCP server's URL, read on the server from the app's base URL. */
  mcpServerUrl: string;
};

export function McpConnectionsSection({
  mcpServerUrl,
}: McpConnectionsSectionProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const claudeCodeCommand = `claude mcp add --transport http faster-fixes ${mcpServerUrl}`;

  const connectionsQuery = useQuery(
    trpc.authenticated.integrations.mcpConnection.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <CopyableLine label="Server URL" content={mcpServerUrl} />
        <CopyableLine label="Claude Code" content={claudeCodeCommand} />
      </div>

      <Separator />

      {matchQueryStatus(connectionsQuery, {
        Loading: (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ),
        Errored: (error) => (
          <Empty className="border-none p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertTriangle />
              </EmptyMedia>
              <EmptyTitle>Failed to load MCP connections</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Empty: (
          <Empty className="border-none p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Plug />
              </EmptyMedia>
              <EmptyTitle>No MCP connections</EmptyTitle>
              <EmptyDescription>
                Add the server&apos;s URL to Claude Code, a Claude app or VS
                Code, then sign in from the browser it opens.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Success: ({ data: connections }) => (
          <div className="flex flex-col">
            {connections.map((connection, index) => (
              <Fragment key={connection.id}>
                {index > 0 && <Separator />}
                <McpConnectionItem connection={connection} />
              </Fragment>
            ))}
            <p className="pt-3 text-xs text-muted-foreground">
              To change what a client may do, connect it again.
            </p>
          </div>
        ),
      })}
    </div>
  );
}

type CopyableLineProps = {
  label: string;
  content: string;
};

function CopyableLine({ label, content }: CopyableLineProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-md border bg-muted/50 py-1.5 pr-1.5 pl-3">
        <code className="min-w-0 flex-1 font-mono text-sm break-all">
          {content}
        </code>
        <CopyButton
          content={content}
          variant="ghost"
          size="icon"
          aria-label={`Copy ${label}`}
        />
      </div>
    </div>
  );
}
