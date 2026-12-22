"use client";

import { getApiV1Deprecation } from "@/app/_constants/api-v1-deprecation";
import { canManageMembers } from "@/app/_domains/organization/_helpers/organization-roles";
import { useActiveMemberRole, useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertTriangle, KeyRound } from "lucide-react";
import Link from "next/link";
import { AgentTokensTable } from "./agent-tokens-table.client";
import { ApiV1DeprecationBanner } from "./api-v1-deprecation-banner";
import { CreateAgentTokenDialog } from "./create-agent-token-dialog.client";

const LINK_CLASS_NAME =
  "text-primary underline underline-offset-4 hover:text-primary/80";

type AgentTokensSectionProps = {
  /** Read on the server: `API_V1_ENABLED` is not exposed to the client. */
  apiV1Ended: boolean;
};

export function AgentTokensSection({ apiV1Ended }: AgentTokensSectionProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const organizationId = activeOrg?.id ?? "";
  const apiV1Deprecation = getApiV1Deprecation();
  const { data: memberRole } = useActiveMemberRole();
  // The roles the token services accept a write from.
  const canManage = canManageMembers(memberRole?.role ?? "");

  const tokensQuery = useQuery(
    trpc.authenticated.developers.agentToken.list.queryOptions(
      { organizationId },
      { enabled: !!activeOrg?.id },
    ),
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row">
        <div>
          <h2 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
            <KeyRound className="size-6 shrink-0" />
            API keys
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Keys for the REST API, autonomous agents, CI, scripts, the npm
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
          </p>
        </div>
        {/* With no key yet, the empty state carries this button. */}
        {canManage && tokensQuery.data?.length !== 0 && (
          <CreateAgentTokenDialog />
        )}
      </div>

      {matchQueryStatus(tokensQuery, {
        Loading: (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ),
        Errored: (error) => (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertTriangle />
              </EmptyMedia>
              <EmptyTitle>Failed to load API keys</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Empty: (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <KeyRound />
              </EmptyMedia>
              <EmptyTitle>No API keys</EmptyTitle>
              <EmptyDescription>
                {canManage
                  ? "Create a key for the REST API, an autonomous agent, CI or an MCP client that cannot sign in."
                  : "An owner or admin of the organization creates API keys."}
              </EmptyDescription>
            </EmptyHeader>
            {canManage && (
              <EmptyContent>
                <CreateAgentTokenDialog />
              </EmptyContent>
            )}
          </Empty>
        ),
        Success: ({ data: tokens }) => (
          <div className="flex flex-col gap-4">
            {apiV1Deprecation && tokens.some((token) => token.stillCallsV1) && (
              <ApiV1DeprecationBanner
                sunsetAt={apiV1Deprecation.sunsetAt}
                ended={apiV1Ended}
              />
            )}
            <AgentTokensTable
              organizationId={organizationId}
              tokens={tokens}
              marksV1Calls={!!apiV1Deprecation}
              canManage={canManage}
            />
          </div>
        ),
      })}
    </div>
  );
}
