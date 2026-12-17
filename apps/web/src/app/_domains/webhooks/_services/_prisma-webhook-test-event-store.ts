import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import type { WebhookTestEventStore } from "./_webhook-test-event-store";

/** The production test Webhook event store. */
export function prismaWebhookTestEventStore(
  db: typeof prisma = prisma,
): WebhookTestEventStore {
  return {
    async createTestDelivery({
      endpointId,
      payload,
      payloadVersion,
      ...event
    }) {
      // One nested write, so Prisma runs it in a single transaction.
      const delivery = await db.webhookDelivery.create({
        data: {
          isTest: true,
          endpoint: { connect: { id: endpointId } },
          webhookEvent: {
            create: {
              ...event,
              snapshots: {
                create: {
                  payloadVersion,
                  payload: payload as Prisma.InputJsonValue,
                },
              },
            },
          },
        },
        select: { id: true },
      });
      return { deliveryId: delivery.id };
    },
  };
}
