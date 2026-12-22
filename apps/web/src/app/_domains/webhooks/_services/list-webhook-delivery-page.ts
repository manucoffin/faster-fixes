import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookManager } from "../_types/webhook-manager";
import { prismaWebhookDeliveryLogStore } from "./_prisma-webhook-delivery-log-store";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type {
  WebhookDeliveryLogStore,
  WebhookDeliveryPagePosition,
} from "./_webhook-delivery-log-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";

type ListWebhookDeliveryPageInput = {
  endpointId: string;
  /** `null` for every status. */
  statuses: WebhookDeliveryStatus[] | null;
  direction: "asc" | "desc";
  /** `null` for the first page. */
  after: WebhookDeliveryPagePosition | null;
  limit: number;
};

type ListWebhookDeliveryPageDependencies = {
  endpointStore: WebhookEndpointStore;
  logStore: WebhookDeliveryLogStore;
};

/**
 * One page of an endpoint's Deliveries by creation time, for a Member or an
 * API token. Allowed on every Plan and while the encryption key is missing,
 * like the dashboard's log. `next` is the position the following page starts
 * after, `null` on the last page.
 */
export async function listWebhookDeliveryPage(
  {
    endpointId,
    statuses,
    direction,
    after,
    limit,
    ...manager
  }: ListWebhookDeliveryPageInput & WebhookManager,
  {
    endpointStore = prismaWebhookEndpointStore(),
    logStore = prismaWebhookDeliveryLogStore(),
  }: Partial<ListWebhookDeliveryPageDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    endpointStore,
  );

  // One row past the page tells whether another page follows.
  const rows = await logStore.listDeliveryPage({
    endpointId: endpoint.id,
    statuses,
    direction,
    after,
    take: limit + 1,
  });
  const items = rows.slice(0, limit);
  const last = items.at(-1);

  return {
    endpointId: endpoint.id,
    items,
    next:
      rows.length > limit && last
        ? { value: last.createdAt, id: last.id }
        : null,
  };
}

export type ListWebhookDeliveryPageOutput = Awaited<
  ReturnType<typeof listWebhookDeliveryPage>
>;
