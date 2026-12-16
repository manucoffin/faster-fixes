import { prisma } from "@workspace/db";
import { WebhookDeliveryStatusEnum } from "../_helpers/webhook-delivery-status";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStore } from "./_webhook-delivery-store";
import { pickWebhookEventSnapshot } from "./_pick-webhook-event-snapshot";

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
              snapshots: { select: { payloadVersion: true, payload: true } },
              feedbackId: true,
              projectId: true,
            },
          },
          endpoint: {
            select: {
              id: true,
              url: true,
              payloadVersion: true,
              disabledAt: true,
              failingSince: true,
              failureEmailSent: true,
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
      const {
        webhookEvent: { snapshots, ...webhookEvent },
        endpoint: { payloadVersion, ...endpoint },
      } = delivery;
      return {
        ...delivery,
        status: WebhookDeliveryStatusEnum.parse(delivery.status),
        webhookEvent: {
          ...webhookEvent,
          payload: pickWebhookEventSnapshot(snapshots, payloadVersion),
        },
        endpoint,
      };
    },
    countAutomaticAttempts(deliveryId) {
      return db.webhookAttempt.count({
        where: { deliveryId, isManual: false },
      });
    },
    async recordAttempt({
      deliveryId,
      attempt,
      progress,
      endpointHealth,
      disabledAt,
    }) {
      await db.$transaction(async (tx) => {
        await tx.webhookAttempt.create({ data: { ...attempt, deliveryId } });
        const { endpointId } = await tx.webhookDelivery.update({
          where: { id: deliveryId },
          data: progress ?? {},
          select: { endpointId: true },
        });
        const disabled = disabledAt
          ? {
              disabledAt,
              disabledCause: "faster_fixes" as const,
              disabledById: null,
            }
          : {};
        if (endpointHealth || disabledAt) {
          await tx.webhookEndpoint.update({
            where: { id: endpointId },
            data: { ...endpointHealth, ...disabled },
          });
        }
        if (disabledAt) {
          await tx.webhookDelivery.updateMany({
            where: { endpointId, status: { in: UNDER_WAY } },
            data: {
              status: "failed",
              stopReason: "endpoint_disabled",
              completedAt: disabledAt,
              nextAttemptAt: null,
            },
          });
        }
      });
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
      await db.webhookEventSnapshot.deleteMany({ where: { webhookEventId } });
    },
  };
}
