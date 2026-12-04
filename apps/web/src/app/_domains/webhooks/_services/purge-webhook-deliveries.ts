import { WEBHOOK_DELIVERY_RETENTION_MS } from "../_helpers/webhook-limits";
import { prismaWebhookSnapshotStore } from "./_prisma-webhook-snapshot-store";
import type { WebhookSnapshotStore } from "./_webhook-snapshot-store";

/**
 * Deletes what Faster Fixes keeps about what it sent once its 30 days are
 * over: the Deliveries created before then, test ones included, with their
 * Attempts, then every Webhook event left with no Delivery. A run whose
 * Delivery went ends by itself at its next Attempt.
 *
 * Also the safety net of snapshot removal: a cascade (a Video with its
 * Feedback) only nulls a Webhook event's references, so any snapshot still
 * left on a real event about deleted Feedback or a deleted Project is cleared.
 */
export async function purgeWebhookDeliveries({
  store = prismaWebhookSnapshotStore(),
  now = () => new Date(),
}: Partial<{ store: WebhookSnapshotStore; now: () => Date }> = {}) {
  const cutoff = new Date(now().getTime() - WEBHOOK_DELIVERY_RETENTION_MS);

  const deletedDeliveries = await store.deleteDeliveriesCreatedBefore(cutoff);
  const deletedWebhookEvents = await store.deleteWebhookEventsWithoutDelivery();
  const clearedPayloads = await store.clearOrphanedWebhookEventPayloads();

  return { deletedDeliveries, deletedWebhookEvents, clearedPayloads };
}
