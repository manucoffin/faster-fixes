"use client";

import { WEBHOOK_DELIVERY_RETENTION_MS } from "@/app/_domains/webhooks/_helpers/webhook-limits";
import type { ListWebhookDeliveriesOutput } from "@/app/_domains/webhooks/_services/list-webhook-deliveries";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { AlertCircle, RefreshCw, Send } from "lucide-react";
import { WebhookDeliveryResponse } from "./webhook-delivery-response";
import { WebhookDeliveryStatusLabel } from "./webhook-delivery-status";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_DAYS = Math.round(WEBHOOK_DELIVERY_RETENTION_MS / DAY_MS);

type WebhookDeliveriesTabProps = {
  endpointId: string;
};

/** The Delivery log of an endpoint, newest first, a page at a time. */
export function WebhookDeliveriesTab({
  endpointId,
}: WebhookDeliveriesTabProps) {
  const trpc = useTRPC();

  const deliveriesQuery = useInfiniteQuery(
    trpc.authenticated.integrations.webhookEndpoint.listDeliveries.infiniteQueryOptions(
      { endpointId },
      { getNextPageParam: (page) => page.nextCursor },
    ),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          Deliveries are kept for {RETENTION_DAYS} days.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void deliveriesQuery.refetch()}
          disabled={deliveriesQuery.isFetching}
        >
          <RefreshCw
            className={cn(deliveriesQuery.isRefetching && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      {matchQueryStatus(deliveriesQuery, {
        Loading: (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ),
        Errored: (error) => (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertCircle />
              </EmptyMedia>
              <EmptyTitle>Failed to load deliveries</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        // The pages are never empty themselves: emptiness is read from the
        // Deliveries they hold.
        Success: ({ data }) => {
          const deliveries = data?.pages.flatMap((page) => page.items) ?? [];
          return deliveries.length > 0 ? (
            <DeliveriesTable deliveries={deliveries} />
          ) : (
            <NoDeliveries />
          );
        },
      })}

      {deliveriesQuery.hasNextPage && (
        <Button
          variant="outline"
          className="self-center"
          onClick={() => void deliveriesQuery.fetchNextPage()}
          disabled={deliveriesQuery.isFetchingNextPage}
        >
          {deliveriesQuery.isFetchingNextPage ? "Loading" : "Load more"}
        </Button>
      )}
    </div>
  );
}

function NoDeliveries() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Send />
        </EmptyMedia>
        <EmptyTitle>No deliveries yet</EmptyTitle>
        <EmptyDescription>
          A delivery appears here each time a subscribed event occurs.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type DeliveriesTableProps = {
  deliveries: ListWebhookDeliveriesOutput["items"];
};

function DeliveriesTable({ deliveries }: DeliveriesTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Status</TableHead>
            <TableHead>Event</TableHead>
            <TableHead>Last response</TableHead>
            <TableHead>Attempts</TableHead>
            <TableHead className="text-right">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {deliveries.map((delivery) => (
            <TableRow key={delivery.id}>
              <TableCell>
                <WebhookDeliveryStatusLabel status={delivery.status} />
              </TableCell>
              <TableCell>
                <span className="flex items-center gap-2">
                  <code className="text-xs">{delivery.eventType}</code>
                  {delivery.isTest && (
                    <Badge variant="secondary" className="font-normal">
                      Test
                    </Badge>
                  )}
                </span>
              </TableCell>
              <TableCell>
                {/* A pending Delivery has not been sent: no response to show. */}
                {delivery.lastAttempt && (
                  <WebhookDeliveryResponse
                    responseStatus={delivery.lastAttempt.responseStatus}
                    durationMs={delivery.lastAttempt.durationMs}
                  />
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {delivery.attemptCount}
              </TableCell>
              <TableCell
                className="text-right text-xs text-muted-foreground"
                title={delivery.createdAt.toLocaleString("en-US")}
              >
                {formatDistanceToNow(delivery.createdAt, { addSuffix: true })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
