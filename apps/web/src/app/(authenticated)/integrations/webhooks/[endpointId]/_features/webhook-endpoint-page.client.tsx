"use client";

import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { AlertCircle, Webhook } from "lucide-react";
import Link from "next/link";
import { getWebhookActionUnavailableReason } from "../_helpers/get-webhook-action-unavailable-reason";
import { WebhookDeliveriesTab } from "./webhook-deliveries-tab.client";
import { WebhookEndpointHeader } from "./webhook-endpoint-header.client";
import { WebhookEndpointSettings } from "./webhook-endpoint-settings.client";

type WebhookEndpointPageProps = {
  endpointId: string;
};

export function WebhookEndpointPage({ endpointId }: WebhookEndpointPageProps) {
  const trpc = useTRPC();

  const endpointQuery = useQuery(
    trpc.authenticated.integrations.webhookEndpoint.get.queryOptions(
      { endpointId },
      // A refusal or a missing endpoint stays so: no point retrying.
      { retry: false },
    ),
  );
  const errorCode = endpointQuery.error?.data?.code;

  return (
    <DashboardPageContent
      breadcrumbs={[
        { label: "Integrations", link: "/integrations" },
        { label: "Webhooks", link: "/integrations" },
        { label: endpointQuery.data?.url ?? "Endpoint" },
      ]}
    >
      {matchQueryStatus(endpointQuery, {
        Loading: (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-80 max-w-full" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-48 w-full" />
          </div>
        ),
        Errored: (error) => {
          if (errorCode === "NOT_FOUND") return <EndpointNotFound />;
          return (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <AlertCircle />
                </EmptyMedia>
                <EmptyTitle>
                  {errorCode === "FORBIDDEN"
                    ? "You cannot view this endpoint"
                    : "Failed to load endpoint"}
                </EmptyTitle>
                <EmptyDescription>
                  {errorCode === "FORBIDDEN"
                    ? "Only owners and admins of the organization manage webhook endpoints."
                    : getErrorMessage(error)}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          );
        },
        Empty: <EndpointNotFound />,
        Success: ({ data: endpoint }) => (
          <div className="flex flex-col gap-6">
            <WebhookEndpointHeader endpoint={endpoint} />
            <Tabs defaultValue="deliveries">
              <TabsList>
                <TabsTrigger value="deliveries">Deliveries</TabsTrigger>
                <TabsTrigger value="settings">Settings</TabsTrigger>
              </TabsList>
              <TabsContent value="deliveries">
                <WebhookDeliveriesTab
                  endpointId={endpoint.id}
                  payloadVersion={endpoint.payloadVersion}
                  eventTypes={endpoint.eventTypes}
                  actionUnavailableReason={getWebhookActionUnavailableReason(
                    endpoint,
                  )}
                />
              </TabsContent>
              <TabsContent value="settings">
                <WebhookEndpointSettings endpoint={endpoint} />
              </TabsContent>
            </Tabs>
          </div>
        ),
      })}
    </DashboardPageContent>
  );
}

function EndpointNotFound() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Webhook />
        </EmptyMedia>
        <EmptyTitle>Endpoint not found</EmptyTitle>
        <EmptyDescription>
          This webhook endpoint does not exist or was deleted.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" asChild>
          <Link href="/integrations">Back to Integrations</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
