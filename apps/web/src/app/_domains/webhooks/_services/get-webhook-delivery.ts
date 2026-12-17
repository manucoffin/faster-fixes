import { NotFoundError } from "@/server/errors/domain-errors";
import { getWebhookRedeliveryRefusal } from "../_helpers/get-webhook-redelivery-refusal";
import { isWebhookEventPayloadDeleted } from "../_helpers/is-webhook-event-payload-deleted";
import { prismaWebhookDeliveryLogStore } from "./_prisma-webhook-delivery-log-store";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookDeliveryLogStore } from "./_webhook-delivery-log-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { WebhookManager } from "../_types/webhook-manager";
import type { GetWebhookDeliveryInput } from "./get-webhook-delivery.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";

type GetWebhookDeliveryDependencies = {
  endpointStore: WebhookEndpointStore;
  logStore: WebhookDeliveryLogStore;
};

/**
 * One Delivery of an endpoint as it opens in the log and in API v2, for a
 * Member or an API token: its Webhook event, its
 * Attempts with what was sent and answered, and whether it can be
 * redelivered. Allowed on every Plan and while the encryption key is missing,
 * like the log. Never clears a snapshot.
 */
export async function getWebhookDelivery(
  {
    endpointId,
    deliveryId,
    ...manager
  }: GetWebhookDeliveryInput & WebhookManager,
  {
    endpointStore = prismaWebhookEndpointStore(),
    logStore = prismaWebhookDeliveryLogStore(),
  }: Partial<GetWebhookDeliveryDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    endpointStore,
  );

  const delivery = await logStore.findDelivery({
    endpointId: endpoint.id,
    deliveryId,
  });
  if (!delivery) throw new NotFoundError("Delivery not found.");

  const { webhookEvent, attempts } = delivery;
  const isPayloadDeleted = isWebhookEventPayloadDeleted(webhookEvent);
  const automaticAttemptCount = attempts.filter(
    ({ isManual }) => !isManual,
  ).length;

  return {
    id: delivery.id,
    endpointId: endpoint.id,
    status: delivery.status,
    isTest: delivery.isTest,
    createdAt: delivery.createdAt,
    completedAt: delivery.completedAt,
    stopReason: delivery.stopReason,
    nextAttemptAt: delivery.nextAttemptAt,
    webhookEvent: { publicId: webhookEvent.publicId, type: webhookEvent.type },
    // Manual Attempts take no rank among the automatic ones.
    nextAttempt:
      delivery.status === "retrying" && delivery.nextAttemptAt
        ? { at: delivery.nextAttemptAt, rank: automaticAttemptCount + 1 }
        : null,
    attempts,
    isPayloadDeleted,
    /** The request body of every Attempt, null when the payload is deleted. */
    payload: isPayloadDeleted ? null : webhookEvent.payload,
    redeliveryRefusal: getWebhookRedeliveryRefusal({
      status: delivery.status,
      isTest: delivery.isTest,
      isPayloadDeleted,
      isEndpointDisabled: endpoint.disabledAt !== null,
    }),
  };
}

export type GetWebhookDeliveryOutput = Awaited<
  ReturnType<typeof getWebhookDelivery>
>;
