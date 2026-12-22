"use client";

import type { ListWebhookEndpointsOutput } from "@/app/_domains/webhooks/_services/list-webhook-endpoints";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertTriangle, CirclePause, Webhook } from "lucide-react";
import { WebhookEndpointListAction } from "./webhook-endpoint-list-action.client";
import { WebhookEndpointRow } from "./webhook-endpoint-row.client";

export function WebhookEndpointList() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const endpointsQuery = useQuery(
    trpc.authenticated.developers.webhookEndpoint.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      // A `member` who opens the address is refused: no point retrying.
      { enabled: !!activeOrg?.id, retry: false },
    ),
  );
  const isForbidden = endpointsQuery.error?.data?.code === "FORBIDDEN";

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
          <EmptyTitle>
            {isForbidden
              ? "You cannot view webhook endpoints"
              : "Failed to load webhook endpoints"}
          </EmptyTitle>
          <EmptyDescription>
            {isForbidden
              ? "Only owners and admins of the organization manage webhook endpoints."
              : "An error occurred while loading your webhook endpoints. Try refreshing the page."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Empty: <NoWebhookEndpoints />,
    Success: ({ data }) =>
      data.endpoints.length === 0 ? (
        <NoWebhookEndpoints list={data} />
      ) : (
        <div className="flex flex-col gap-3">
          {!data.hasWebhooksFeature && (
            <Alert>
              <CirclePause />
              <AlertTitle>
                These endpoints receive nothing on this plan.
              </AlertTitle>
              <AlertDescription>
                They are kept as they are, and receive events again once the
                plan includes webhooks.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col divide-y">
            {data.endpoints.map((endpoint) => (
              <WebhookEndpointRow key={endpoint.id} endpoint={endpoint} />
            ))}
          </div>
          <WebhookEndpointListAction list={data} />
        </div>
      ),
  });
}

type NoWebhookEndpointsProps = {
  list?: ListWebhookEndpointsOutput;
};

function NoWebhookEndpoints({ list }: NoWebhookEndpointsProps) {
  return (
    <Empty className="border-none p-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Webhook />
        </EmptyMedia>
        <EmptyTitle>No webhook endpoints</EmptyTitle>
        <EmptyDescription>
          An endpoint is notified when feedback is submitted or its status
          changes.
        </EmptyDescription>
      </EmptyHeader>
      {list && (
        <EmptyContent>
          <WebhookEndpointListAction list={list} />
        </EmptyContent>
      )}
    </Empty>
  );
}
