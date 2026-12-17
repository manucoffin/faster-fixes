import { prisma } from "@workspace/db";
import { z } from "zod";
import { WebhookDeliveryStatusEnum } from "../_helpers/webhook-delivery-status";
import { WebhookDeliveryStopReasonEnum } from "../_helpers/webhook-delivery-stop-reason";
import type { WebhookDeliveryLogStore } from "./_webhook-delivery-log-store";
import { pickWebhookEventSnapshot } from "./_pick-webhook-event-snapshot";

// The Attempt service stores the headers it sent as a flat string record.
const RequestHeadersSchema = z.record(z.string(), z.string());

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
    async listDeliveryPage({ endpointId, statuses, direction, after, take }) {
      const past = direction === "desc" ? "lt" : "gt";
      const deliveries = await db.webhookDelivery.findMany({
        where: {
          endpointId,
          ...(statuses ? { status: { in: statuses } } : {}),
          // Keyset: ties on the creation time broken by id, so none is skipped.
          ...(after
            ? {
                OR: [
                  { createdAt: { [past]: after.value } },
                  { createdAt: after.value, id: { [past]: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: direction }, { id: direction }],
        take,
        select: {
          id: true,
          status: true,
          isTest: true,
          stopReason: true,
          nextAttemptAt: true,
          completedAt: true,
          createdAt: true,
          webhookEvent: { select: { publicId: true, type: true } },
          _count: { select: { attempts: true } },
        },
      });

      return deliveries.map(({ _count, ...delivery }) => ({
        ...delivery,
        status: WebhookDeliveryStatusEnum.parse(delivery.status),
        stopReason: WebhookDeliveryStopReasonEnum.nullable().parse(
          delivery.stopReason,
        ),
        attemptCount: _count.attempts,
      }));
    },
    async findDelivery({ endpointId, deliveryId }) {
      const delivery = await db.webhookDelivery.findFirst({
        where: { id: deliveryId, endpointId },
        select: {
          id: true,
          status: true,
          isTest: true,
          createdAt: true,
          completedAt: true,
          nextAttemptAt: true,
          stopReason: true,
          endpoint: { select: { payloadVersion: true } },
          webhookEvent: {
            select: {
              publicId: true,
              type: true,
              snapshots: { select: { payloadVersion: true, payload: true } },
              feedbackId: true,
              projectId: true,
            },
          },
          attempts: {
            orderBy: [{ attemptedAt: "asc" }, { id: "asc" }],
            select: {
              id: true,
              attemptedAt: true,
              durationMs: true,
              responseStatus: true,
              failureReason: true,
              responseBody: true,
              requestHeaders: true,
              isManual: true,
            },
          },
        },
      });
      if (!delivery) return null;
      const {
        endpoint,
        webhookEvent: { snapshots, ...webhookEvent },
        ...rest
      } = delivery;

      return {
        ...rest,
        webhookEvent: {
          ...webhookEvent,
          payload: pickWebhookEventSnapshot(snapshots, endpoint.payloadVersion),
        },
        status: WebhookDeliveryStatusEnum.parse(delivery.status),
        stopReason: WebhookDeliveryStopReasonEnum.nullable().parse(
          delivery.stopReason,
        ),
        attempts: delivery.attempts.map((attempt) => ({
          ...attempt,
          requestHeaders: RequestHeadersSchema.parse(attempt.requestHeaders),
        })),
      };
    },
  };
}
