import { WEBHOOK_DELIVERY_LOG_PAGE_SIZE } from "../_helpers/webhook-limits";
import { prismaWebhookDeliveryLogStore } from "./_prisma-webhook-delivery-log-store";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookDeliveryLogStore } from "./_webhook-delivery-log-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { ListWebhookDeliveriesInput } from "./list-webhook-deliveries.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";

type ListWebhookDeliveriesDependencies = {
  endpointStore: WebhookEndpointStore;
  logStore: WebhookDeliveryLogStore;
};

/**
 * One page of an endpoint's Delivery log, newest first, and the cursor of the
 * next page, null on the last one. Allowed on every Plan and while the
 * encryption key is missing, so an Organization can always read its history.
 */
export async function listWebhookDeliveries(
  {
    endpointId,
    cursor,
    userId,
  }: ListWebhookDeliveriesInput & { userId: string },
  {
    endpointStore = prismaWebhookEndpointStore(),
    logStore = prismaWebhookDeliveryLogStore(),
  }: Partial<ListWebhookDeliveriesDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    endpointStore,
  );

  // One extra row tells whether a next page exists without a count.
  const deliveries = await logStore.listDeliveries({
    endpointId: endpoint.id,
    cursor: cursor ?? null,
    limit: WEBHOOK_DELIVERY_LOG_PAGE_SIZE + 1,
  });
  const items = deliveries.slice(0, WEBHOOK_DELIVERY_LOG_PAGE_SIZE);
  const hasMore = deliveries.length > WEBHOOK_DELIVERY_LOG_PAGE_SIZE;

  return {
    items,
    nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
  };
}

export type ListWebhookDeliveriesOutput = Awaited<
  ReturnType<typeof listWebhookDeliveries>
>;
