import { prisma } from "@workspace/db";
import { Prisma } from "@workspace/db/types";
import { WEBHOOK_TEST_EVENT_ID_PREFIX } from "../_helpers/webhook-limits";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type {
  WebhookEventsAbout,
  WebhookSnapshotStore,
} from "./_webhook-snapshot-store";

const UNDER_WAY: WebhookDeliveryStatus[] = ["pending", "retrying"];

function whereAbout(about: WebhookEventsAbout) {
  return "feedbackIds" in about
    ? { feedbackId: { in: about.feedbackIds } }
    : { projectId: about.projectId };
}

/**
 * The production snapshot store. Given a transaction client, its writes join
 * the caller's transaction.
 */
export function prismaWebhookSnapshotStore(
  db: Prisma.TransactionClient = prisma,
): WebhookSnapshotStore {
  return {
    async clearWebhookEventPayloads(about) {
      await db.webhookEvent.updateMany({
        where: { ...whereAbout(about), payload: { not: Prisma.DbNull } },
        data: { payload: Prisma.DbNull },
      });
    },
    async failDeliveriesUnderWay({ about, stopReason, completedAt }) {
      await db.webhookDelivery.updateMany({
        where: {
          webhookEvent: whereAbout(about),
          status: { in: UNDER_WAY },
        },
        data: {
          status: "failed",
          stopReason,
          completedAt,
          nextAttemptAt: null,
        },
      });
    },
    async deleteDeliveriesCreatedBefore(cutoff) {
      // Their Attempts go by the schema's cascade.
      const { count } = await db.webhookDelivery.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      return count;
    },
    async deleteWebhookEventsWithoutDelivery() {
      const { count } = await db.webhookEvent.deleteMany({
        where: { deliveries: { none: {} } },
      });
      return count;
    },
    async clearOrphanedWebhookEventPayloads() {
      const { count } = await db.webhookEvent.updateMany({
        where: {
          payload: { not: Prisma.DbNull },
          NOT: { publicId: { startsWith: WEBHOOK_TEST_EVENT_ID_PREFIX } },
          OR: [{ feedbackId: null }, { projectId: null }],
        },
        data: { payload: Prisma.DbNull },
      });
      return count;
    },
  };
}
