import { prismaWebhookDeliveryStore } from "./_prisma-webhook-delivery-store";
import type { WebhookDeliveryStore } from "./_webhook-delivery-store";

/**
 * Fails a Delivery the durable function runner gave up on while it was still
 * under way, with the "runner gave up" stop reason. Not an Attempt: no health
 * field changes and no email is requested. A finished Delivery keeps its
 * outcome.
 */
export async function stopGivenUpWebhookDelivery(
  { deliveryId }: { deliveryId: string },
  {
    store = prismaWebhookDeliveryStore(),
    now = () => new Date(),
  }: Partial<{ store: WebhookDeliveryStore; now: () => Date }> = {},
): Promise<void> {
  await store.failDelivery({
    deliveryId,
    stopReason: "runner_gave_up",
    completedAt: now(),
  });
}
