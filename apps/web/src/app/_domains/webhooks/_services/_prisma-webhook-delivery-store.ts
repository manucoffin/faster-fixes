import { prisma } from "@workspace/db";
import { Prisma } from "@workspace/db/types";
import { WebhookDeliveryStatusEnum } from "../_helpers/webhook-delivery-status";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStore } from "./_webhook-delivery-store";

const UNDER_WAY: WebhookDeliveryStatus[] = ["pending", "retrying"];

/** The production Webhook delivery store. */
export function prismaWebhookDeliveryStore(
  db: typeof prisma = prisma,
): WebhookDeliveryStore {
  return {
    async findDelivery(deliveryId) {
      const delivery = await db.webhookDelivery.findUnique({
        where: { id: deliveryId },
        select: {
          id: true,
          status: true,
          isTest: true,
          nextAttemptAt: true,
          webhookEvent: {
            select: {
              id: true,
              publicId: true,
              payload: true,
              feedbackId: true,
              projectId: true,
            },
          },
          endpoint: {
            select: {
              id: true,
              url: true,
              disabledAt: true,
              signingSecrets: {
                select: {
                  id: true,
                  secretEncrypted: true,
                  createdAt: true,
                  expiresAt: true,
                },
              },
            },
          },
        },
      });
      if (!delivery) return null;
      return {
        ...delivery,
        status: WebhookDeliveryStatusEnum.parse(delivery.status),
      };
    },
    countAutomaticAttempts(deliveryId) {
      return db.webhookAttempt.count({
        where: { deliveryId, isManual: false },
      });
    },
    async recordAttempt({ deliveryId, attempt, progress }) {
      await db.$transaction([
        db.webhookAttempt.create({ data: { ...attempt, deliveryId } }),
        db.webhookDelivery.update({
          where: { id: deliveryId },
          data: progress,
        }),
      ]);
    },
    async failDelivery({ deliveryId, stopReason, completedAt }) {
      // Conditional on the status, so a Delivery that finished meanwhile
      // keeps its outcome.
      await db.webhookDelivery.updateMany({
        where: { id: deliveryId, status: { in: UNDER_WAY } },
        data: {
          status: "failed",
          stopReason,
          completedAt,
          nextAttemptAt: null,
        },
      });
    },
    async clearWebhookEventPayload(webhookEventId) {
      await db.webhookEvent.update({
        where: { id: webhookEventId },
        data: { payload: Prisma.DbNull },
      });
    },
  };
}
