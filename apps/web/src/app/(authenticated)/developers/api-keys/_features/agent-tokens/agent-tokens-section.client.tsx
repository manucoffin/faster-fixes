"use client";

import { getApiV1Deprecation } from "@/app/_constants/api-v1-deprecation";
import { canManageMembers } from "@/app/_domains/organization/_helpers/organization-roles";
import { useActiveMemberRole, useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertTriangle, KeyRound } from "lucide-react";
import { Fragment } from "react";
import { AgentTokenItem } from "./agent-token-item.client";
import { ApiV1DeprecationBanner } from "./api-v1-deprecation-banner";
import { CreateAgentTokenDialog } from "./create-agent-token-dialog.client";

type AgentTokensSectionProps = {
  /** Read on the server: `API_V1_ENABLED` is not exposed to the client. */
  apiV1Ended: boolean;
};

export function AgentTokensSection({ apiV1Ended }: AgentTokensSectionProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const apiV1Deprecation = getApiV1Deprecation();
  const { data: memberRole } = useActiveMemberRole();
  // The roles the token services accept a write from.
  const canManage = canManageMembers(memberRole?.role ?? "");

  const tokensQuery = useQuery(
    trpc.authenticated.developers.agentToken.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(tokensQuery, {
    Loading: (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    ),
    Errored: (
      <Empty className="border-none p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle />
          </EmptyMedia>
          <EmptyTitle>Failed to load tokens</EmptyTitle>
          <EmptyDescription>
            An error occurred while loading your API tokens. Try refreshing the
            page.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Empty: (
      <Empty className="border-none p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <KeyRound />
          </EmptyMedia>
          <EmptyTitle>No API tokens</EmptyTitle>
          <EmptyDescription>
            {canManage
              ? "Create a token for the REST API, an autonomous agent, CI or an MCP client that cannot sign in."
              : "An owner or admin of the organization creates API tokens."}
          </EmptyDescription>
        </EmptyHeader>
        {canManage && <CreateAgentTokenDialog />}
      </Empty>
    ),
    Success: ({ data: tokens }) => (
      <div className="flex flex-col">
        {apiV1Deprecation && tokens.some((token) => token.stillCallsV1) && (
          <ApiV1DeprecationBanner
            sunsetAt={apiV1Deprecation.sunsetAt}
            ended={apiV1Ended}
          />
        )}
        {tokens.map((token, index) => (
          <Fragment key={token.id}>
            {index > 0 && <Separator />}
            <AgentTokenItem
              token={token}
              marksV1Call={!!apiV1Deprecation && token.stillCallsV1}
              canManage={canManage}
            />
          </Fragment>
        ))}
        {canManage && (
          <div className="pt-3">
            <CreateAgentTokenDialog />
          </div>
        )}
      </div>
    ),
  });
}
