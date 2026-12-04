import { prisma } from "@workspace/db";
import { WebhookDeliveryStatusEnum } from "../_helpers/webhook-delivery-status";
import type { WebhookDeliveryLogStore } from "./_webhook-delivery-log-store";

/** The production Delivery log store. */
export function prismaWebhookDeliveryLogStore(
  db: typeof prisma = prisma,
): WebhookDeliveryLogStore {
  return {
    async listDeliveries({ endpointId, cursor, limit }) {
      const deliveries = await db.webhookDelivery.findMany({
        where: { endpointId },
        // The id breaks ties between Deliveries created in the same instant,
        // so a cursor never skips nor repeats one.
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          status: true,
          isTest: true,
          createdAt: true,
          webhookEvent: { select: { type: true } },
          _count: { select: { attempts: true } },
          attempts: {
            orderBy: [{ attemptedAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { responseStatus: true, durationMs: true },
          },
        },
      });

      return deliveries.map(
        ({ webhookEvent, _count, attempts, ...delivery }) => {
          const last = attempts[0];
          return {
            ...delivery,
            status: WebhookDeliveryStatusEnum.parse(delivery.status),
            eventType: webhookEvent.type,
            attemptCount: _count.attempts,
            lastAttempt: last
              ? {
                  responseStatus: last.responseStatus,
                  durationMs: last.durationMs,
                }
              : null,
          };
        },
      );
    },
  };
}
