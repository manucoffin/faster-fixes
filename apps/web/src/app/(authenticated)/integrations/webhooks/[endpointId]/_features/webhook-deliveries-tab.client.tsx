"use client";

import { WEBHOOK_DELIVERY_RETENTION_DAYS } from "@/app/_domains/webhooks/_helpers/webhook-limits";
import type { ListWebhookDeliveriesOutput } from "@/app/_domains/webhooks/_services/list-webhook-deliveries";
import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Badge } from "@workspace/ui/components/badge";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { AlertCircle, ChevronRight, RefreshCw, Send } from "lucide-react";
import { Fragment, useState } from "react";
import { WebhookDeliveryDetail } from "./webhook-delivery-detail.client";
import { WebhookDeliveryResponse } from "../../../_features/webhooks/webhook-delivery-response";
import { WebhookDeliveryStatusLabel } from "./webhook-delivery-status";
import {
  SendWebhookTestEventButton,
  SendWebhookTestEventDialog,
} from "./send-webhook-test-event-dialog.client";

type WebhookDeliveriesTabProps = {
  endpointId: string;
  /** The endpoint's, which sets the types the test event offers. */
  payloadVersion: number;
  /** The types the endpoint is registered for, to preselect the test event's. */
  eventTypes: WebhookEventType[];
  /** Why the endpoint's actions are unavailable (Plan, encryption key), null when they are not. */
  actionUnavailableReason: string | null;
};

/** The Delivery log of an endpoint, newest first, a page at a time. */
export function WebhookDeliveriesTab({
  endpointId,
  payloadVersion,
  eventTypes,
  actionUnavailableReason,
}: WebhookDeliveriesTabProps) {
  const trpc = useTRPC();
  const [isTestEventOpen, setTestEventOpen] = useState(false);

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
          Deliveries are kept for {WEBHOOK_DELIVERY_RETENTION_DAYS} days.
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
            <DeliveriesTable
              endpointId={endpointId}
              deliveries={deliveries}
              actionUnavailableReason={actionUnavailableReason}
            />
          ) : (
            <NoDeliveries
              actionUnavailableReason={actionUnavailableReason}
              onSendTestEvent={() => setTestEventOpen(true)}
            />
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

      {/* Outside the empty state, which the refetch after a send replaces. */}
      <SendWebhookTestEventDialog
        endpointId={endpointId}
        payloadVersion={payloadVersion}
        eventTypes={eventTypes}
        open={isTestEventOpen}
        onOpenChange={setTestEventOpen}
      />
    </div>
  );
}

type NoDeliveriesProps = {
  actionUnavailableReason: string | null;
  onSendTestEvent: () => void;
};

function NoDeliveries({
  actionUnavailableReason,
  onSendTestEvent,
}: NoDeliveriesProps) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Send />
        </EmptyMedia>
        <EmptyTitle>No deliveries yet</EmptyTitle>
        <EmptyDescription>
          A delivery appears here each time a subscribed event occurs. Send a
          test event to check your endpoint now.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <SendWebhookTestEventButton
          variant="default"
          unavailableReason={actionUnavailableReason}
          onClick={onSendTestEvent}
        />
      </EmptyContent>
    </Empty>
  );
}

type DeliveriesTableProps = {
  endpointId: string;
  actionUnavailableReason: string | null;
  deliveries: ListWebhookDeliveriesOutput["items"];
};

function DeliveriesTable({
  endpointId,
  deliveries,
  actionUnavailableReason,
}: DeliveriesTableProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>Status</TableHead>
            <TableHead>Event</TableHead>
            <TableHead>Last response</TableHead>
            <TableHead>Attempts</TableHead>
            <TableHead className="text-right">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {deliveries.map((delivery) => {
            const isOpen = delivery.id === openId;
            return (
              <Fragment key={delivery.id}>
                <TableRow
                  className="cursor-pointer"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : delivery.id)}
                >
                  <TableCell>
                    <ChevronRight
                      className={cn(
                        "size-4 text-muted-foreground transition-transform",
                        isOpen && "rotate-90",
                      )}
                    />
                  </TableCell>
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
                    {formatDistanceToNow(delivery.createdAt, {
                      addSuffix: true,
                    })}
                  </TableCell>
                </TableRow>
                {isOpen && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={6}
                      className="bg-muted/20 p-4 whitespace-normal"
                    >
                      <WebhookDeliveryDetail
                        endpointId={endpointId}
                        deliveryId={delivery.id}
                        actionUnavailableReason={actionUnavailableReason}
                      />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
