"use client";

import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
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
import { AlertTriangle, Webhook } from "lucide-react";
import { CreateWebhookEndpointDialog } from "./create-webhook-endpoint-dialog.client";
import { WebhookEndpointRow } from "./webhook-endpoint-row.client";

export function WebhookEndpointList() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const endpointsQuery = useQuery(
    trpc.authenticated.integrations.webhookEndpoint.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(endpointsQuery, {
    Loading: (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    ),
    Errored: (
      <Empty className="border-none p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle />
          </EmptyMedia>
          <EmptyTitle>Failed to load webhook endpoints</EmptyTitle>
          <EmptyDescription>
            An error occurred while loading your webhook endpoints. Try
            refreshing the page.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Empty: (
      <Empty className="border-none p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Webhook />
          </EmptyMedia>
          <EmptyTitle>No webhook endpoints</EmptyTitle>
          <EmptyDescription>
            Add an endpoint to be notified when feedback is submitted or its
            status changes.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <CreateWebhookEndpointDialog />
        </EmptyContent>
      </Empty>
    ),
    dataKey: "endpoints",
    Success: ({ data }) => (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col divide-y">
          {data.endpoints.map((endpoint) => (
            <WebhookEndpointRow key={endpoint.id} endpoint={endpoint} />
          ))}
        </div>
        <div className="flex flex-col items-start gap-2">
          <CreateWebhookEndpointDialog disabled={!data.canAddEndpoint} />
          {!data.canAddEndpoint && (
            <p className="text-sm text-muted-foreground">
              This organization has the maximum number of webhook endpoints.
              Delete one before adding another.
            </p>
          )}
        </div>
      </div>
    ),
  });
}
